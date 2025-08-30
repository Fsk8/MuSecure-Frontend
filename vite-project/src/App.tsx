import { useState } from "react";
import MuSecureReg from "./components/MuSecureReg";
import AnchorCalibration from "./components/AnchorCalibration";

export default function App() {
  const [cid, setCid] = useState("");
  const [hash, setHash] = useState("");

  return (
    <div className="container py-4">
      {/* ...Connect y otros... */}
      <MuSecureReg onCid={setCid} onHash={setHash} />
      <AnchorCalibration presetCid={cid} presetHash={hash} />
    </div>
  );
}
