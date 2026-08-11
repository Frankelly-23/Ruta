const fs = require('fs');
const os = require('os');
const path = require('path');
const ngrok = require('@expo/ngrok');

const tunnelName = String(process.argv[2] || `carrito-${Date.now()}`)
  .toLowerCase()
  .replace(/[^a-z0-9-]/g, '-')
  .slice(0, 42);

const readExpoNgrokToken = () => {
  const expoNgrokSource = require.resolve('@expo/cli/build/src/start/server/AsyncNgrok.js');
  const source = fs.readFileSync(expoNgrokSource, 'utf8');
  const match = source.match(/authToken:\s*["']([^"']+)["']/);

  if (!match) {
    throw new Error('Could not read Expo\'s bundled ngrok credentials. Reinstall frontend dependencies.');
  }

  return match[1];
};

const shutdown = async (exitCode = 0) => {
  try {
    await ngrok.kill();
  } finally {
    process.exit(exitCode);
  }
};

process.once('SIGINT', () => shutdown(0));
process.once('SIGTERM', () => shutdown(0));

(async () => {
  const configPath = path.join(os.homedir(), '.expo', 'ngrok.yml');
  const commonOptions = {
    authtoken: readExpoNgrokToken(),
    configPath,
    proto: 'http',
    bind_tls: true,
  };

  const apiUrl = await ngrok.connect({
    ...commonOptions,
    hostname: `${tunnelName}-2323.exp.direct`,
    port: 2323,
  });

  const metroUrl = await ngrok.connect({
    ...commonOptions,
    hostname: `${tunnelName}-8081.exp.direct`,
    port: 8081,
  });

  console.log(`API_URL=${apiUrl}`);
  console.log(`METRO_URL=${metroUrl}`);

  // Keep the ngrok agent alive for the entire Expo development session.
  setInterval(() => {}, 2 ** 30);
})().catch((error) => {
  console.error(error?.stack || error);
  shutdown(1);
});
