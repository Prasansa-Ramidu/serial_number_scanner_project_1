import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } from "@zxing/library";
import axios from "axios";

function App() {
  const [mode, setMode] = useState(null); // "qr" or "barcode"
  const [message, setMessage] = useState("Select scan mode.");
  const [scanning, setScanning] = useState(false);
  const html5QrRef = useRef(null);
  const barcodeReaderRef = useRef(null);
  const videoRef = useRef(null);
  const lastScanned = useRef(null);

  const validateSerial = (serial) => {
    return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,20}$/.test(serial);
  };

  const sendToServer = async (serial) => {
    try {
      const res = await axios.post("http://172.16.200.95:5000/api/serials", { serial });
      setMessage(res.data.message || "Serial sent to server.");
    } catch (err) {
      setMessage(err.response?.data?.message || "Server error.");
    }
  };

  const handleScan = (serial) => {
    const clean = serial.trim().toUpperCase();
    if (lastScanned.current === clean) return;
    lastScanned.current = clean;
    setTimeout(() => (lastScanned.current = null), 1500);

    if (!validateSerial(clean)) {
      setMessage(`Invalid serial: ${clean}`);
      return;
    }
    setMessage(`Serial detected: ${clean}`);
    stopScanning();
    sendToServer(clean);
  };

  const startQRScanner = async () => {
    await stopScanning();                 // Stop any previous scanning
    setMode("qr");
    setScanning(true);
    await new Promise((r) => requestAnimationFrame(r)); // Wait for DOM update
    setMessage("Starting QR scanner...");

    const qrScanner = new Html5Qrcode("qr-reader");
    html5QrRef.current = qrScanner;

    try {
      const devices = await Html5Qrcode.getCameras();

      if (!devices || devices.length === 0) {
        setMessage("No cameras found");
        return;
      }

      // Prefer back camera if available, otherwise first device
      let cameraId = devices.find(
        (d) => d.label && /(back|rear|environment)/i.test(d.label)
      )?.id;

      if (!cameraId) {
        cameraId = devices[0].id; // Always fall back to first camera
      }

      await qrScanner.start(
        // cameraId,
        { facingMode: "environment" },
        { fps: 15, qrbox: 250 },
        (text) => handleScan(text),
        () => {}
      );

      setMessage("QR scanner started");
    } catch (err) {
      setMessage("QR scanner error: " + err);
    }
  };


  // Start Barcode scanner (example)
  const startBarcodeScanner = async () => {
    await stopScanning();
    setMode("barcode");
    setScanning(true);
    await new Promise((r) => requestAnimationFrame(r));

    if (videoRef.current) videoRef.current.setAttribute("playsinline", "true");

    // Set up barcode scanner with hints for barcode formats
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.QR_CODE,
    ]);

    const codeReader = new BrowserMultiFormatReader(hints);
    barcodeReaderRef.current = codeReader;

    try {
      const devices = await codeReader.listVideoInputDevices();

      if (!devices || devices.length === 0) {
        setMessage("No camera found");
        return;
      }

      let deviceId =
        devices.find((d) => /(back|rear|environment)/i.test(d.label))?.deviceId ||
        devices[0].deviceId;

      // Request media stream with constraints for better focus/resolution
      const constraints = {
        video: {
          // deviceId: { exact: deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          focusMode: "environment",
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      // Give camera time to focus before decoding
      setTimeout(() => {
        codeReader.decodeFromVideoDevice(deviceId, videoRef.current, (result, err) => {
          if (result) handleScan(result.getText());
        });
      }, 500);

      // IMPORTANT: Use correct method name (decodeFromVideoDevice)
      codeReader.decodeFromVideoDevice(
        { deviceId: deviceId, width: { ideal: 1280 }, height: { ideal: 720 } },
        videoRef.current,
        (result, err) => {
          if (result) {
            console.log("Barcode detected:", result.getText());
            handleScan(result.getText());
          }
          // optionally handle err, but ignore 'NotFoundException' for quietness
          if (err && err.name !== "NotFoundException"){
            console.warn("Barcode scan error: ", err);
          }
        }
      );
      setMessage("Barcode scanner started");
    } catch (err) {
      setMessage("Barcode scanner error: " + err);
    }
  };

  const stopScanning = async () => {
    if (html5QrRef.current) {
      try {
        await html5QrRef.current.stop();
        html5QrRef.current.clear();
      } catch(e) {}
      html5QrRef.current = null;
    }

    if (barcodeReaderRef.current) {
      try {
        barcodeReaderRef.current.reset();
        // Stop camera stream tracks to release camera
        if (videoRef.current && videoRef.current.srcObject) {
          videoRef.current.srcObject.getTracks().forEach((track) => track.stop());
          videoRef.current.srcObject = null;
        }
        // Small delay to free resources
        await new Promise((res) => setTimeout(res, 100));
      } catch (e) {
        console.warn("Error stopping Barcode scanner:", e);
      }
      barcodeReaderRef.current = null;
    }
    
    setScanning(false);
    setMessage("Scanner stopped");
  };

  return (
    <div className="App" style={{ textAlign: "center", color: "white" }}>
      <h2>Serial Number Scanner</h2>

      {!scanning && (
        <div>
          <button onClick={startQRScanner}>Scan QR Code</button>
          <button onClick={startBarcodeScanner}>Scan Bar code</button>
        </div>
      )}

      {mode === "qr" && <div id="qr-reader" style={{ width: "320px", margin: "1rem auto" }} />}
      {mode === "barcode" && <video ref={videoRef} playsInline style={{ width: "320px"}} />}

      <p>{message}</p>
      {scanning && (
        <button onClick={stopScanning} style={{ marginTop: "12px" }}>
          Stop Scanning
        </button>
      )}
    </div>
  );
}

export default App;




















































// import React, { useEffect, useRef, useState } from "react";
// import { Html5Qrcode, Html5QrcodeSupportedFormats} from "html5-qrcode";
// import axios from "axios";

// function App() {
//   const [message, setMessage] = useState("Initializing scanner...");
//   const [scanning, setScanning] = useState(true);
//   const scannerRef = useRef(null);
//   const hasStarted = useRef(false);
//   const lastScanned = useRef(null);
//   const readerId = "reader";

//   useEffect(() => {
//     if (!hasStarted.current) {
//       hasStarted.current = true;
//       startScanner();
//     }
//     return () => stopScanner();
//   }, []);

//   const onScanSuccess = async (decodedText) => { //decodedResult excluded
//     if (!scanning) return;
//     const serial = decodedText.trim().toUpperCase();

//     // Skip if same as last scanned within 1.5s
//     if (lastScanned.current === serial) return;
//     lastScanned.current = serial; //
//     setTimeout(() => { lastScanned.current = null; }, 1500);


//     // adjust validation to your serial format
//     if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,20}$/.test(serial)) {
//       setMessage("Scanned value doesn't match serial pattern: " + serial);
//       return;
//     }

//     setMessage("Serial detected: " + serial);
//     setScanning(false);
//     stopScanner();

//     try {
//       // If testing from phone, replace localhost with your PC LAN IP
//       const res = await axios.post("http://localhost:5000/api/serials", { serial });
//       setMessage(res.data.message || "Serial sent to server.");
//     } catch (err) {
//       if (err.response?.data?.message) { // err.response && err.response.data && 
//         setMessage(err.response.data.message);
//       } else {
//         setMessage("Server error. Check backend or network.");
//         console.error(err);
//       }
//     }
//   };

//   const onScanFailure = (error) => {
//     if (error && !error.includes("QR code not found")) {
//       console.debug('Scan error:', error);
//     }
//     //console.debug('scan failure', error);
//   };

//   const startScanner = async () => {
//     try {
//       const html5QrCode = new Html5Qrcode(readerId, { verbose: false });
//       scannerRef.current = html5QrCode;

//       const devices = await Html5Qrcode.getCameras();
//       let cameraId = devices && devices.length ? devices[0].id : null;
//       if (devices && devices.length > 1) {
//         const env = devices.find((d) => /(back|rear|environment)/i.test(d.label || ""));
//         if (env) cameraId = env.id;
//       }

//       if (!cameraId) {
//         setMessage("No camera found.");
//         return;
//       }

//       const config = {
//         fps: 15,
//         // qrbox: { width: 400, height: 250 },
//         videoConstraints: {
//           facingMode: "environment",
//           width: { ideal: 1920 },
//           height: { ideal: 1080 },
//           focusMode: "continuous"
//         },
//         formatsToSupport: [
//           Html5QrcodeSupportedFormats.QR_CODE,
//           Html5QrcodeSupportedFormats.CODE_128,
//           Html5QrcodeSupportedFormats.CODE_39,
//           Html5QrcodeSupportedFormats.EAN_13,
//           Html5QrcodeSupportedFormats.UPC_A,
//           Html5QrcodeSupportedFormats.CODE_93,
//           Html5QrcodeSupportedFormats.EAN_8,
//           Html5QrcodeSupportedFormats.UPC_E,
//           Html5QrcodeSupportedFormats.ITF,
//         ],
//       };

//       setMessage("Starting camera...");
//       await html5QrCode.start(cameraId, config, onScanSuccess, onScanFailure);
//       setMessage("Camera started. Point to barcode or QR code.");
//     } catch (err) {
//       console.error("Scanner start error:", err);
//       setMessage("Unable to start camera: " + (err.message || err));
//     }
//   };

//   const stopScanner = async () => {
//     const html5QrCode = scannerRef.current;
//     if (html5QrCode) {
//       try {
//         await html5QrCode.stop();
//       } catch (err) {
//         // ignore
//       }
//       try {
//         html5QrCode.clear();
//       } catch (err) {
//         // ignore
//       }
//       scannerRef.current = null;
//     }
//   };

//   const resetScanner = async () => {
//     setScanning(true);
//     setMessage("Restarting scanner...");
//     await startScanner();
//   };

//   return (
//     <div className="App">
//       <h2>Serial Number Scanner</h2>
//       <div id={readerId} style={{ width: "320px", margin: "0 auto" }}></div>
//       <p>{message}</p>
//       {!scanning && (
//         <div style={{ marginTop: "12px" }}>
//           <button onClick={resetScanner}>Scan again</button>
//         </div>
//       )}
//     </div>
//   );
// }

// export default App;







