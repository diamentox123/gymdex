// Rozszerza app.json: adres bazowy wersji web (PWA) z env, np. „/panda-strength”
// dla GitHub Pages. Bez zmiennej build działa z korzenia domeny (lokalnie).
module.exports = ({ config }) => {
  const baseUrl = process.env.PWA_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
