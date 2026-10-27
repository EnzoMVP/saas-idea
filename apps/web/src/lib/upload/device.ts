// Escolha do caminho de envio pelo aparelho. Ver ESPECIFICACAO §6.5.

interface NetworkInformation {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

type Nav = Navigator & {
  deviceMemory?: number;
  connection?: NetworkInformation;
};

export interface DeviceInfo {
  /** Celular/tablet ou aparelho com pouca memória: manda o .zip inteiro e o servidor processa. */
  preferServerZip: boolean;
  /** Dados móveis (quando o navegador informa). */
  cellular: boolean;
  /** Otimizar PNG no navegador vale a pena (memória e CPU suficientes). */
  canOptimise: boolean;
}

export function detectDevice(
  nav: Nav = navigator,
  mobileWidth = 768,
): DeviceInfo {
  const coarse =
    typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const narrow =
    typeof innerWidth === "number" ? innerWidth < mobileWidth : false;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent);
  const lowMemory = nav.deviceMemory !== undefined && nav.deviceMemory <= 2;
  const mobile = mobileUa || (coarse && narrow);
  const conn = nav.connection;
  const cellular =
    conn?.type === "cellular" ||
    (conn?.type === undefined &&
      mobile &&
      (conn?.effectiveType === "3g" || conn?.effectiveType === "2g"));
  return {
    preferServerZip: mobile || lowMemory,
    cellular: Boolean(cellular || conn?.saveData),
    canOptimise:
      !mobile && (nav.deviceMemory === undefined || nav.deviceMemory > 4),
  };
}

/** Acima disso, em dados móveis, pedimos confirmação ("use o Wi-Fi"). */
export const CELLULAR_WARNING_BYTES = 50 * 1024 * 1024;
