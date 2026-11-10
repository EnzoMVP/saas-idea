// Script inline do layout do painel (fora do módulo "use client": o servidor precisa do texto, não de uma
// referência de componente). Guarda o convite de instalação do Chrome antes do React.
export const INSTALL_READY_EVENT = "capricha:install-ready";
export const INSTALLED_EVENT = "capricha:installed";

/**
 * Script do layout do painel: guarda o convite de instalação do Chrome assim que ele chega (antes do React)
 * e avisa quando o app foi instalado.
 */
export const INSTALL_CAPTURE_SCRIPT = `(function(){if(window.__capInstallHooked)return;window.__capInstallHooked=1;window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__capInstall=e;window.dispatchEvent(new Event("${INSTALL_READY_EVENT}"))});window.addEventListener("appinstalled",function(){window.__capInstall=null;window.dispatchEvent(new Event("${INSTALLED_EVENT}"))})})();`;
