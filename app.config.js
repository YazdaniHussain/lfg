// app.json holds the settings; this file only adds Android push setup.
// Push on Android goes through Firebase, which needs google-services.json.
// It is NOT kept in git: locally it sits next to this file (git-ignored);
// for EAS builds it is uploaded as a file variable:
//   eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview
const { existsSync } = require("fs");

module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (existsSync("./google-services.json") ? "./google-services.json" : undefined);
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
