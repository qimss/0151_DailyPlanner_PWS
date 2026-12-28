const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi.json');

const swaggerUiOptions = {
  customSiteTitle: 'DailyPlanner API Docs',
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
