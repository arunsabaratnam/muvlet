import ExpoModulesCore
import AVFoundation
import Vision
import UIKit

public class MuvletPoseModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MuvletPose")
    AsyncFunction("requestPermission") { (promise: Promise) in
      AVCaptureDevice.requestAccess(for: .video) { granted in
        promise.resolve(granted)
      }
    }
    Function("permissionStatus") { () -> String in
      switch AVCaptureDevice.authorizationStatus(for: .video) {
      case .notDetermined: return "undetermined"
      case .authorized: return "granted"
      case .denied: return "denied"
      case .restricted: return "restricted"
      @unknown default: return "denied"
      }
    }
    AsyncFunction("audioRoute") { () -> String in
      let headphones: [AVAudioSession.Port] = [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .airPlay]
      let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
      return outputs.contains { headphones.contains($0.portType) } ? "headphones" : "speaker"
    }
    Function("setVoiceActive") { (active: Bool) in
      let session = AVAudioSession.sharedInstance()
      do {
        if active {
          try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
          try session.setActive(true)
        } else {
          try session.setActive(false, options: .notifyOthersOnDeactivation)
        }
      } catch {
        // Axel still speaks on whatever session iOS keeps.
      }
    }
    View(MuvletPoseView.self) {
      Events("onPose", "onStatus")
      Prop("active") { (view: MuvletPoseView, active: Bool) in
        view.setActive(active)
      }
    }
  }
}

final class MuvletPoseView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
  let onPose = EventDispatcher()
  let onStatus = EventDispatcher()
  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "muvlet.pose", qos: .userInitiated)
  private var preview: AVCaptureVideoPreviewLayer!
  // All capture state is owned by queue. UI/notifications only enqueue updates.
  private var wanted = false
  private var attached = false
  private var foreground = true
  private var configured = false
  private var lastFrame = -Double.infinity
  private var observers: [NSObjectProtocol] = []

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    preview = AVCaptureVideoPreviewLayer(session: session)
    preview.videoGravity = .resizeAspect
    layer.addSublayer(preview)
    foreground = UIApplication.shared.applicationState == .active
    let center = NotificationCenter.default
    observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.queue.async { [weak self] in
        self?.foreground = false
        self?.wanted = false // Never restart automatically after an interruption.
        self?.updateSession()
      }
    })
    observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.queue.async { [weak self] in self?.foreground = true }
    })
    for name in [AVCaptureSession.wasInterruptedNotification, AVCaptureSession.runtimeErrorNotification] {
      observers.append(center.addObserver(forName: name, object: session, queue: nil) { [weak self] _ in
        self?.queue.async { [weak self] in
          self?.wanted = false
          self?.updateSession()
          self?.status("Camera interrupted. Stop and start a new session.")
        }
      })
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
    if let connection = preview.connection, connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = true
      }
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    let isAttached = window != nil
    queue.async { [weak self] in
      self?.attached = isAttached
      self?.updateSession()
    }
  }

  func setActive(_ active: Bool) {
    queue.async { [weak self] in
      self?.wanted = active
      self?.updateSession()
    }
  }

  private func status(_ message: String) {
    DispatchQueue.main.async { [weak self] in self?.onStatus(["message": message]) }
  }

  private func configure() throws {
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    session.sessionPreset = .vga640x480
    guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) else {
      throw NSError(domain: "MuvletPose", code: 1, userInfo: [NSLocalizedDescriptionKey: "Front camera unavailable."])
    }
    let input = try AVCaptureDeviceInput(device: camera)
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    guard session.canAddInput(input) else {
      throw NSError(domain: "MuvletPose", code: 2, userInfo: [NSLocalizedDescriptionKey: "Cannot attach camera."])
    }
    session.addInput(input)
    guard session.canAddOutput(output) else {
      session.removeInput(input)
      throw NSError(domain: "MuvletPose", code: 3, userInfo: [NSLocalizedDescriptionKey: "Cannot read camera frames."])
    }
    session.addOutput(output)
    output.setSampleBufferDelegate(self, queue: queue)
    // Rotate the actual pixel buffers to portrait before Vision sees them.
    if let connection = output.connection(with: .video) {
      if connection.isVideoOrientationSupported { connection.videoOrientation = .portrait }
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = false
      }
    }
    configured = true
    DispatchQueue.main.async { [weak self] in self?.setNeedsLayout() }
  }

  private func updateSession() {
    guard wanted && attached && foreground else {
      if session.isRunning { session.stopRunning() }
      lastFrame = -Double.infinity
      return
    }
    guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else {
      status("Camera permission is required. Enable it in Settings.")
      return
    }
    do {
      if !configured { try configure() }
      if !session.isRunning { session.startRunning() }
    } catch {
      wanted = false
      status(error.localizedDescription)
    }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard wanted && foreground && attached, let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let time = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
    guard time.isFinite, time - lastFrame >= 0.125 else { return }
    lastFrame = time
    autoreleasepool {
      do {
        let request = VNDetectHumanBodyPoseRequest()
        try VNImageRequestHandler(cvPixelBuffer: buffer, orientation: .up, options: [:]).perform([request])
        let results = request.results ?? []
        var joints: [String: [String: Double]] = [:]
        let names: [(String, VNHumanBodyPoseObservation.JointName)] = [
          ("leftShoulder", .leftShoulder), ("rightShoulder", .rightShoulder),
          ("leftElbow", .leftElbow), ("rightElbow", .rightElbow),
          ("leftWrist", .leftWrist), ("rightWrist", .rightWrist),
          ("leftHip", .leftHip), ("rightHip", .rightHip),
          ("leftKnee", .leftKnee), ("rightKnee", .rightKnee),
          ("leftAnkle", .leftAnkle), ("rightAnkle", .rightAnkle)
        ]
        if results.count == 1, let points = try results.first?.recognizedPoints(.all) {
          for (name, key) in names {
            if let point = points[key] {
              joints[name] = ["x": Double(point.location.x), "y": 1 - Double(point.location.y), "confidence": Double(point.confidence)]
            }
          }
        }
        let payload: [String: Any] = [
          "timestamp": time * 1000,
          "aspectRatio": Double(CVPixelBufferGetWidth(buffer)) / Double(CVPixelBufferGetHeight(buffer)),
          "people": results.count, "joints": joints
        ]
        DispatchQueue.main.async { [weak self] in self?.onPose(payload) }
      } catch {
        wanted = false
        updateSession()
        status("Pose detection failed. Stop and start a new session.")
      }
    }
  }

  deinit {
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    let captureSession = session
    queue.async { if captureSession.isRunning { captureSession.stopRunning() } }
  }
}
