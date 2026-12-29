import "server-only";
import QRCode from "qrcode";
import { viewerUrl } from "./env";

export const eventQr = (code: string) =>
  QRCode.toDataURL(viewerUrl(code), { width: 640, margin: 2, color: { dark: "#1b2147", light: "#ffffff" } });
