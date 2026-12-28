const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi.json');

const SWAGGER_UI_CDN = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14';

const swaggerUiOptions = {
  customSiteTitle: 'DailyPlanner API Docs',
  customCssUrl: `${SWAGGER_UI_CDN}/swagger-ui.css`,
  customJs: [
    `${SWAGGER_UI_CDN}/swagger-ui-bundle.js`,
    `${SWAGGER_UI_CDN}/swagger-ui-standalone-preset.js`,
  ],
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    docExpansion: 'list',
    filter: true,
  },
};

function setupSwagger(app, routePath = '/api-docs') {
  app.get(`${routePath}.json`, (req, res) => {
    res.json(openapiSpec);
  });

  app.use(routePath, swaggerUi.serve, swaggerUi.setup(openapiSpec, swaggerUiOptions));
}

module.exports = {
  openapiSpec,
  swaggerUiOptions,
  setupSwagger,
};
