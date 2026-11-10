// Sobe web + worker acessíveis pelo celular na mesma rede Wi‑Fi: `pnpm dev:lan`.
// Troca os endereços que o app usa (link da loja, login e imagens) pelo IP do PC na rede,
// sem mexer no .env. No PC, abra pelo mesmo IP (localhost também funciona para o login).
import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";

const PORT = process.env.PORT ?? "3000";
const S3_PORT = "8333";

// Prefere 192.168.x.x (Wi‑Fi de casa); ignora adaptadores virtuais (WSL, Hyper-V, VPN).
function lanAddress() {
  const candidates = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (/vEthernet|WSL|Hyper-V|VirtualBox|VMware|Loopback/i.test(name))
      continue;
    for (const a of addrs ?? []) {
      if (a.family === "IPv4" && !a.internal) candidates.push(a.address);
    }
  }
  return (
    candidates.find((ip) => ip.startsWith("192.168.")) ??
    candidates.find((ip) => ip.startsWith("10.")) ??
    candidates[0]
  );
}

const ip = process.env.DEV_LAN_HOST ?? lanAddress();
if (!ip) {
  console.error(
    "Não achei o IP do PC na rede. Defina DEV_LAN_HOST=192.168.x.x",
  );
  process.exit(1);
}

const appUrl = `http://${ip}:${PORT}`;
const env = {
  ...process.env,
  DEV_LAN_HOST: ip,
  PORT,
  NEXT_PUBLIC_APP_URL: appUrl,
  BETTER_AUTH_URL: appUrl,
  BETTER_AUTH_TRUSTED_ORIGINS: `http://localhost:${PORT},${appUrl}`,
  S3_PUBLIC_ENDPOINT: `http://${ip}:${S3_PORT}`,
};

console.log(`\n  No celular (mesmo Wi‑Fi): ${appUrl}\n`);

const child = spawn("pnpm", ["dev"], { env, stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 0));
