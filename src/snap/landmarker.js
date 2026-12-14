import { FaceLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let promise = null;

/** Loads once and is reused every time the camera opens. */
export function getLandmarker() {
  if (!promise) {
    const fileset = { wasmLoaderPath, wasmBinaryPath };
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 2,
      outputFaceBlendshapes: false,
      minFaceDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    promise = FaceLandmarker.createFromOptions(fileset, options('GPU'))
      .catch(() => FaceLandmarker.createFromOptions(fileset, options('CPU')))
      .catch((err) => {
        promise = null;
        throw err;
      });
  }
  return promise;
}
