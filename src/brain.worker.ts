import { decide } from "./bot";
self.onmessage = ({ data: { view, side, rejected, stamp, serial } }) => {
  let action = null;
  try {
    action = decide(view, side, rejected);
  } catch {}
  self.postMessage({ action, stamp, serial });
};
