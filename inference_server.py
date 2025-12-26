"""
YOLOv8 Ambulance Detection Inference Server

Run with:
    python inference_server.py

Then the frontend (camera.js) can call:
    GET  http://localhost:5000/health
    POST http://localhost:5000/detect
"""

import base64
from io import BytesIO

import cv2
import numpy as np
from PIL import Image
from flask import Flask, request, jsonify
from flask_cors import CORS
from ultralytics import YOLO

# ==========================
# CONFIG
# ==========================

# Absolute path to your trained model
# Adjust if you renamed/relocated it
MODEL_PATH = r"E:\STEM 26\SmartRoadRand\trained_models\ambulance_detector2\weights\best.pt"

# If you prefer relative path (when running from E:\STEM 26):
# MODEL_PATH = "trained_models/ambulance_detector3/weights/best.pt"

# ==========================
# APP INIT
# ==========================

app = Flask(__name__)
CORS(app)  # allow requests from browser (localhost, file://, etc.)

print("\n" + "=" * 60)
print("🚀 Starting YOLOv8 Ambulance Inference Server")
print("=" * 60)
print(f"👉 Loading model from: {MODEL_PATH}")

try:
    model = YOLO(MODEL_PATH)
    MODEL_LOADED = True
    print("✅ Model loaded successfully")
except Exception as e:
    MODEL_LOADED = False
    print("❌ Error loading model:", e)


# ==========================
# HELPERS
# ==========================

def decode_base64_image(data_url: str) -> np.ndarray:
    """
    Convert a base64 data URL from the browser to a BGR OpenCV image.
    camera.js sends canvas.toDataURL('image/jpeg', 0.8)
    """
    # data_url looks like: "data:image/jpeg;base64,XXXXX..."
    if "," in data_url:
        _, b64data = data_url.split(",", 1)
    else:
        b64data = data_url

    image_bytes = base64.b64decode(b64data)
    image = Image.open(BytesIO(image_bytes)).convert("RGB")
    image_np = np.array(image)
    # Convert RGB -> BGR for OpenCV/YOLO (optional, YOLO can handle RGB too)
    image_bgr = cv2.cvtColor(image_np, cv2.COLOR_RGB2BGR)
    return image_bgr


# ==========================
# ROUTES
# ==========================

@app.route("/health", methods=["GET"])
def health():
    """Health check endpoint used by camera.js"""
    return jsonify({
        "status": "ok" if MODEL_LOADED else "error",
        "model_loaded": MODEL_LOADED,
        "model_path": MODEL_PATH
    })


@app.route("/detect", methods=["POST"])
def detect():
    """
    Main detection endpoint.

    Expects JSON:
        { "image": "data:image/jpeg;base64,....." }

    Returns JSON:
        {
            "success": true,
            "detections": [
                {
                    "class": "ambulance" | "car",
                    "confidence": 0.97,
                    "bbox": [x1, y1, x2, y2]
                },
                ...
            ],
            "ambulance_detected": true/false
        }
    """
    if not MODEL_LOADED:
        return jsonify({
            "success": False,
            "error": "Model not loaded"
        }), 500

    try:
        data = request.get_json(force=True)
        image_data = data.get("image", "")

        if not image_data:
            return jsonify({
                "success": False,
                "error": "No image data provided"
            }), 400

        # Decode to OpenCV image
        frame = decode_base64_image(image_data)

        # Run YOLO inference (no verbose spam)
        results = model(frame, conf=0.5, verbose=False)

        detections = []
        ambulance_detected = False

        for result in results:
            boxes = result.boxes
            for box in boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                x1, y1, x2, y2 = box.xyxy[0].tolist()

                # Map class id -> class name (0=car, 1=ambulance)
                class_name = "ambulance" if cls_id == 1 else "car"

                if class_name == "ambulance":
                    ambulance_detected = True

                detections.append({
                    "class": class_name,
                    "confidence": round(conf, 3),
                    "bbox": [int(x1), int(y1), int(x2), int(y2)]
                })

        return jsonify({
            "success": True,
            "detections": detections,
            "ambulance_detected": ambulance_detected
        })

    except Exception as e:
        print("❌ Detection error:", e)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route("/", methods=["GET"])
def index():
    return (
        "<h1>YOLO Ambulance Inference Server</h1>"
        "<p>Status: {}</p>".format("OK" if MODEL_LOADED else "Model load failed")
    )


if __name__ == "__main__":
    print("📡 Server running at: http://localhost:5000")
    print("🏥 Health check:      http://localhost:5000/health")
    print("🔍 Detect endpoint:   http://localhost:5000/detect (POST)")
    print("=" * 60 + "\n")
    app.run(host="0.0.0.0", port=5000, debug=False)
