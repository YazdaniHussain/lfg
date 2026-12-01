// Dev helper for `npm run tunnel`: some home routers (e.g. Jio) refuse to look
// up Expo's tunnel addresses (*.expo.app / *.exp.direct), so `expo start
// --tunnel` fails with "getaddrinfo ENOTFOUND". This file is loaded before
// Expo starts and looks up ONLY those tunnel addresses through Google /
// Cloudflare DNS. Every other address uses the computer's normal DNS.
// It changes nothing on the computer and is not part of the app.
const dns = require("dns");

const resolver = new dns.Resolver();
resolver.setServers(["8.8.8.8", "1.1.1.1"]);
const TUNNEL = /(\.expo\.app|\.exp\.direct|\.ngrok\.io|\.ngrok-free\.app)$/i;
const normalLookup = dns.lookup;

dns.lookup = function lookup(hostname, options, callback) {
  if (typeof options === "function") {
    callback = options;
    options = {};
  } else if (typeof options === "number") {
    options = { family: options };
  }
  options = options || {};
  if (!TUNNEL.test(String(hostname))) return normalLookup.call(dns, hostname, options, callback);

  resolver.resolve4(hostname, (error, addresses) => {
    if (error || !addresses || !addresses.length) return normalLookup.call(dns, hostname, options, callback);
    if (options.all) callback(null, addresses.map((address) => ({ address, family: 4 })));
    else callback(null, addresses[0], 4);
  });
};
