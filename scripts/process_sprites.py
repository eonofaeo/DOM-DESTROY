import os
import sys
import cv2
import numpy as np


def find_split_index(gray: np.ndarray, axis: int) -> int:
    """Find cleanest white-gutter split near the center (38%..62%) along axis."""
    h, w = gray.shape
    size = h if axis == 0 else w
    lo = int(size * 0.38)
    hi = int(size * 0.62)
    # Count non-white pixels along each row/col
    non_white = (gray < 242).astype(np.int32)
    profile = non_white.sum(axis=1 if axis == 0 else 0)
    sub = profile[lo:hi]
    if len(sub) == 0:
        return size // 2
    min_val = sub.min()
    # Prefer index closest to center among minimum-ink lines
    candidates = np.where(sub == min_val)[0] + lo
    center = size // 2
    best = min(candidates, key=lambda idx: abs(idx - center))
    return int(best)


def extract_transparent_pose(bgr: np.ndarray) -> np.ndarray:
    """Remove exterior white background via border flood-fill with clean edge feathering."""
    h, w = bgr.shape[:2]
    # Convert to HSV / Lab / Gray for reliable white detection
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    sat = hsv[:, :, 1]

    # Candidate background pixels: bright and low-saturation
    bg_cand = ((gray >= 236) & (sat <= 32)).astype(np.uint8) * 255

    # Flood-fill from a 1px padded border so enclosed white highlights inside character stay opaque
    padded = np.zeros((h + 2, w + 2), dtype=np.uint8)
    padded[1:-1, 1:-1] = bg_cand
    padded[0, :] = 255
    padded[-1, :] = 255
    padded[:, 0] = 255
    padded[:, -1] = 255

    # Connected components on background candidates starting from (0, 0)
    num_labels, labels = cv2.connectedComponents(padded, connectivity=4)
    bg_label = labels[0, 0]
    ext_bg = (labels[1:-1, 1:-1] == bg_label)

    # Also remove enclosed pure-white background holes (e.g. between arms/legs, cloak straps, halo rings)
    inner_white = ((gray >= 247) & (sat <= 14)).astype(np.uint8)
    n_holes, hole_labels, hole_stats, _ = cv2.connectedComponentsWithStats(inner_white, connectivity=4)
    enclosed_bg = np.zeros((h, w), dtype=bool)
    for lbl in range(1, n_holes):
        if hole_stats[lbl, cv2.CC_STAT_AREA] >= 18:
            enclosed_bg |= (hole_labels == lbl)

    alpha = np.where(ext_bg | enclosed_bg, 0, 255).astype(np.uint8)

    # Remove tiny stray dust speckles (< 40 pixels)
    fg_mask = (alpha > 0).astype(np.uint8)
    n_fg, fg_labels, stats, _ = cv2.connectedComponentsWithStats(fg_mask, connectivity=8)
    if n_fg > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        max_area = areas.max() if len(areas) else 0
        for lbl in range(1, n_fg):
            if stats[lbl, cv2.CC_STAT_AREA] < max(36, max_area * 0.004):
                alpha[fg_labels == lbl] = 0

    # Smooth anti-aliased fringe removal on border pixels
    kernel = np.ones((3, 3), np.uint8)
    dilated_bg = cv2.dilate((alpha == 0).astype(np.uint8), kernel, iterations=1)
    edge_band = (dilated_bg > 0) & (alpha > 0)
    # Soften bright edge halo pixels
    edge_luma = gray[edge_band].astype(np.float32)
    edge_alpha = np.clip((248.0 - edge_luma) / 48.0, 0.0, 1.0) * 255.0
    alpha[edge_band] = np.minimum(alpha[edge_band], edge_alpha.astype(np.uint8))

    # Despill bright white fringes on semi-transparent pixels by darkening slightly toward dark ink
    bgra = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
    bgra[:, :, 3] = alpha

    # Clean fully transparent RGB to 0
    bgra[alpha == 0, :3] = 0
    return bgra


def normalize_frame(bgra: np.ndarray, out_size: int = 384) -> np.ndarray:
    """Tight-crop to non-transparent pixels and center onto out_size x out_size canvas."""
    alpha = bgra[:, :, 3]
    ys, xs = np.where(alpha > 12)
    if len(xs) == 0 or len(ys) == 0:
        return np.zeros((out_size, out_size, 4), dtype=np.uint8)

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = bgra[y0:y1, x0:x1]

    ch, cw = crop.shape[:2]
    target_box = int(out_size * 0.86)
    scale = min(target_box / max(cw, 1), target_box / max(ch, 1))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    resized = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    canvas = np.zeros((out_size, out_size, 4), dtype=np.uint8)

    # Center horizontally, align near bottom (with 7% margin) so stance transitions stay grounded
    ox = (out_size - nw) // 2
    oy = max(0, out_size - int(out_size * 0.07) - nh)
    canvas[oy:oy + nh, ox:ox + nw] = resized
    return canvas


def process_sheet(sheet_path: str, out_dir: str, char_name: str):
    img = cv2.imread(sheet_path, cv2.IMREAD_COLOR)
    if img is None:
        print(f"ERROR: Cannot read {sheet_path}", file=sys.stderr)
        return False

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    split_y = find_split_index(gray, axis=0)
    split_x = find_split_index(gray, axis=1)

    quads = [
        ("idle", img[0:split_y, 0:split_x]),
        ("aim", img[0:split_y, split_x:]),
        ("fire", img[split_y:, 0:split_x]),
        ("ult", img[split_y:, split_x:]),
    ]

    os.makedirs(out_dir, exist_ok=True)
    for pose_name, quad in quads:
        bgra = extract_transparent_pose(quad)
        norm = normalize_frame(bgra, out_size=384)
        out_path = os.path.join(out_dir, f"{char_name}-{pose_name}.png")
        cv2.imwrite(out_path, norm)
        print(f"Wrote {out_path} ({norm.shape[1]}x{norm.shape[0]})")
    return True


def main():
    raw_dir = r"d:\a\desolate-online\assets\raw"
    out_dir = r"d:\a\desolate-online\public\assets\sprites"
    os.makedirs(out_dir, exist_ok=True)

    # Copy/optimize hero background if present
    hero_src = next((os.path.join(raw_dir, f) for f in ("hero-bg.png", "hero-bg.jpg") if os.path.exists(os.path.join(raw_dir, f))), None)
    if hero_src:
        hero_dst = r"d:\a\desolate-online\public\assets\hero-bg.png"
        hero_img = cv2.imread(hero_src, cv2.IMREAD_COLOR)
        if hero_img is not None:
            cv2.imwrite(hero_dst, hero_img)
            print(f"Copied {hero_dst}")

    sheets = [
        ("kairo-sheet", "kairo"),
        ("nyx-sheet", "nyx"),
        ("raze-sheet", "raze"),
        ("valkyrie-sheet", "valkyrie"),
    ]
    for base, name in sheets:
        p = next((os.path.join(raw_dir, f"{base}{ext}") for ext in (".png", ".jpg", ".jpeg") if os.path.exists(os.path.join(raw_dir, f"{base}{ext}"))), None)
        if p:
            process_sheet(p, out_dir, name)
        else:
            print(f"Missing {base}")


if __name__ == "__main__":
    main()
