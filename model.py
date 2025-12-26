"""
YOLOv8 Ambulance Detection - Local Training (Roboflow Export, TRAIN-ONLY)

✅ You said: "My exported dataset is only train (no valid split)."
This script will:
1) Create a validation split automatically from your train set (copy, not move)
2) Create/patch data.yaml correctly for Ultralytics YOLO
3) Train YOLOv8 to detect:
      0 = car
      1 = ambulance
4) Save model to:
      trained_models/ambulance_detector/weights/best.pt
5) Run validation at the end (so you get mAP/precision/recall)

Expected Roboflow-ish structure (train only):
E:\\STEM 26\\SmartRoadRand\\dataset\\
  train\\images\\*.jpg
  train\\labels\\*.txt
  data.yaml  (optional - this script will create/patch it)

If your folder names are different, edit DATASET_DIR below.
"""

import os
import random
import shutil
from pathlib import Path

import yaml

try:
    from ultralytics import YOLO
except ImportError:
    raise SystemExit("Install required packages:\n  pip install ultralytics opencv-python pyyaml")


# =========================
# EDIT THESE
# =========================
DATASET_DIR = Path(r"E:\STEM 26\SmartRoadRand\dataset")  # Roboflow-exported dataset folder
PROJECT_DIR = Path.cwd()                                # where trained_models will be created
MODEL_BASE = "yolov8s.pt"                               # yolov8n.pt (faster) / yolov8s.pt (better)
EPOCHS = 10
IMGSZ = 640
BATCH = 16
DEVICE = "cpu"  # set to 0 if you have NVIDIA GPU
VAL_RATIO = 0.2  # 20% of train will be copied into valid/
SEED = 42
# =========================


def ensure_train_structure(dataset_dir: Path):
    train_images = dataset_dir / "train" / "images"
    train_labels = dataset_dir / "train" / "labels"

    if not train_images.exists():
        raise SystemExit(f"Missing folder: {train_images}")
    if not train_labels.exists():
        raise SystemExit(f"Missing folder: {train_labels}")

    return train_images, train_labels


def list_images(folder: Path):
    exts = {".jpg", ".jpeg", ".png", ".bmp", ".JPG", ".JPEG", ".PNG", ".BMP"}
    return [p for p in folder.iterdir() if p.is_file() and p.suffix in exts]


def label_for_image(img_path: Path, train_labels_dir: Path) -> Path:
    return train_labels_dir / f"{img_path.stem}.txt"


def quick_label_check(lbl_path: Path):
    # Must exist and contain at least one valid YOLO line: cls x y w h
    if not lbl_path.exists():
        return False
    txt = lbl_path.read_text(encoding="utf-8").strip()
    if not txt:
        return False
    for line in txt.splitlines():
        parts = line.strip().split()
        if len(parts) != 5:
            return False
        try:
            cls = int(float(parts[0]))
            x, y, w, h = map(float, parts[1:])
        except Exception:
            return False
        if cls not in (0, 1):
            return False
        if not all(0.0 <= v <= 1.0 for v in (x, y, w, h)):
            return False
    return True


def make_valid_split_copy(dataset_dir: Path, val_ratio: float, seed: int):
    """
    Create valid/images and valid/labels by COPYING from train.
    (Copying keeps your original train set intact.)
    """
    train_images, train_labels = ensure_train_structure(dataset_dir)

    valid_images = dataset_dir / "valid" / "images"
    valid_labels = dataset_dir / "valid" / "labels"
    valid_images.mkdir(parents=True, exist_ok=True)
    valid_labels.mkdir(parents=True, exist_ok=True)

    # If valid already has files, do nothing
    if any(valid_images.iterdir()) and any(valid_labels.iterdir()):
        print("✅ valid/ already exists and is not empty. Skipping split creation.")
        return

    imgs = list_images(train_images)
    if len(imgs) < 10:
        raise SystemExit(f"Not enough training images ({len(imgs)}) to create a validation split.")

    # Keep only images that have good labels
    good = []
    bad = 0
    for img in imgs:
        lbl = label_for_image(img, train_labels)
        if quick_label_check(lbl):
            good.append(img)
        else:
            bad += 1

    if len(good) < 10:
        raise SystemExit(
            f"Too few valid labeled images found ({len(good)}). "
            f"Bad/missing labels: {bad}. Fix labels then retry."
        )

    random.seed(seed)
    random.shuffle(good)
    k = max(1, int(val_ratio * len(good)))
    val_imgs = good[:k]

    print(f"🧪 Creating validation split by copying {len(val_imgs)}/{len(good)} images into valid/ ...")

    for img in val_imgs:
        lbl = label_for_image(img, train_labels)

        shutil.copy2(img, valid_images / img.name)
        shutil.copy2(lbl, valid_labels / f"{img.stem}.txt")

    print("✅ Validation split created.")


def write_or_patch_data_yaml(dataset_dir: Path):
    """
    Create a clean data.yaml that YOLO understands (Windows-safe).
    """
    data_yaml_path = dataset_dir / "data.yaml"

    config = {
        "path": str(dataset_dir.resolve()),
        "train": "train/images",
        "val": "valid/images",
        "names": {0: "car", 1: "ambulance"},
    }

    with open(data_yaml_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(config, f, sort_keys=False)

    print(f"✅ data.yaml written at: {data_yaml_path}")
    return data_yaml_path


def train_and_save(data_yaml_path: Path, project_dir: Path):
    model = YOLO(MODEL_BASE)

    results = model.train(
        data=str(data_yaml_path),
        epochs=EPOCHS,
        imgsz=IMGSZ,
        batch=BATCH,
        device=DEVICE,
        project=str(project_dir / "trained_models"),
        name="ambulance_detector",
        patience=30,
        save=True,
        plots=True,

        # Good defaults for small datasets
        mosaic=1.0,
        close_mosaic=10,
        mixup=0.1,
        fliplr=0.5,
        flipud=0.0,
        hsv_h=0.02,
        hsv_s=0.8,
        hsv_v=0.5,
        degrees=10,
        translate=0.1,
        scale=0.5,
        shear=5.0,
    )

    best_path = project_dir / "trained_models" / "ambulance_detector" / "weights" / "best.pt"
    print("\n✅ Training finished.")
    print(f"📌 Best model path: {best_path}")

    return best_path, results


def validate_model(best_model_path: Path, data_yaml_path: Path):
    if not best_model_path.exists():
        print(f"❌ best.pt not found at: {best_model_path}")
        return None

    model = YOLO(str(best_model_path))
    metrics = model.val(data=str(data_yaml_path))
    print("\n📊 Validation Metrics:")
    print(f"  mAP50:     {metrics.box.map50:.3f}")
    print(f"  mAP50-95:  {metrics.box.map:.3f}")
    print(f"  Precision: {metrics.box.mp:.3f}")
    print(f"  Recall:    {metrics.box.mr:.3f}")
    return metrics


def main():
    print("=" * 70)
    print("🚀 YOLOv8 Training (TRAIN-only Roboflow dataset) → Auto-valid split")
    print("=" * 70)
    print(f"Dataset: {DATASET_DIR}")
    print(f"Model:   {MODEL_BASE}")
    print(f"Epochs:  {EPOCHS} | imgsz: {IMGSZ} | batch: {BATCH} | device: {DEVICE}")
    print(f"Val split: {int(VAL_RATIO * 100)}% (copied from train)")
    print("=" * 70)

    # 1) Ensure train exists
    ensure_train_structure(DATASET_DIR)

    # 2) Create valid split if missing/empty
    make_valid_split_copy(DATASET_DIR, VAL_RATIO, SEED)

    # 3) Write clean data.yaml
    data_yaml_path = write_or_patch_data_yaml(DATASET_DIR)

    # 4) Train and save model
    best_model_path, _ = train_and_save(data_yaml_path, PROJECT_DIR)

    # 5) Validate
    validate_model(best_model_path, data_yaml_path)

    print("\n✅ Done.")
    print("Next: set your Flask inference MODEL_PATH to the best.pt path above.")
    print("Then your frontend will draw boxes + probabilities (confidence).")


if __name__ == "__main__":
    # Basic Windows path checks
    if not DATASET_DIR.exists():
        raise SystemExit(f"Dataset folder not found: {DATASET_DIR}")
    main()
