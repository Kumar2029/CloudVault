const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const spec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'CloudVault API',
      version: '2.0.0',
      description: 'Enterprise cloud storage platform API — file management, chunked uploads, sharing, versioning, search, analytics.',
    },
    servers: [{ url: '/api', description: 'API Server' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
      },
      schemas: {
        File: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            originalName: { type: 'string' },
            mimeType: { type: 'string' },
            size: { type: 'string' },
            sha256: { type: 'string' },
            isFavorite: { type: 'boolean' },
            isTrashed: { type: 'boolean' },
            version: { type: 'integer' },
            createdAt: { type: 'string', format: 'date-time' },
          }
        },
        Error: {
          type: 'object',
          properties: { error: { type: 'string' } }
        }
      }
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/auth/signup': {
        post: { tags: ['Auth'], summary: 'Register', security: [], requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['email','password','name'], properties: { email: {type:'string'}, password: {type:'string'}, name: {type:'string'} }}}}}, responses: { '201': { description: 'User created with token' }}}
      },
      '/auth/login': {
        post: { tags: ['Auth'], summary: 'Login', security: [], requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['email','password'], properties: { email: {type:'string'}, password: {type:'string'} }}}}}, responses: { '200': { description: 'Token returned' }}}
      },
      '/files': {
        get: { tags: ['Files'], summary: 'List files', parameters: [{name:'folderId',in:'query',schema:{type:'string'}},{name:'search',in:'query',schema:{type:'string'}},{name:'favorites',in:'query',schema:{type:'string'}},{name:'trashed',in:'query',schema:{type:'string'}}], responses: { '200': { description: 'File list' }}}
      },
      '/files/upload': {
        post: { tags: ['Files'], summary: 'Upload files (≤50MB each, max 20)', requestBody: { content: { 'multipart/form-data': { schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' }}, folderId: {type:'string'} }}}}}, responses: { '201': { description: 'Files created' }}}
      },
      '/files/{id}/download': {
        get: { tags: ['Files'], summary: 'Download file', parameters: [{name:'id',in:'path',required:true,schema:{type:'string'}}], responses: { '200': { description: 'File stream' }}}
      },
      '/files/{id}/preview': {
        get: { tags: ['Files'], summary: 'Preview file (range support for video)', parameters: [{name:'id',in:'path',required:true,schema:{type:'string'}}], responses: { '200': { description: 'File stream inline' }}}
      },
      '/files/{id}/thumbnail': {
        get: { tags: ['Files'], summary: 'Get generated thumbnail', parameters: [{name:'id',in:'path',required:true,schema:{type:'string'}}], responses: { '200': { description: 'JPEG thumbnail' }}}
      },
      '/uploads/initiate': {
        post: { tags: ['Uploads'], summary: 'Initiate chunked upload', requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['filename','fileSize','mimeType'], properties: { filename:{type:'string'}, fileSize:{type:'integer'}, mimeType:{type:'string'}, folderId:{type:'string'} }}}}}, responses: { '201': { description: 'Upload session created' }}}
      },
      '/uploads/{uploadId}/chunk': {
        post: { tags: ['Uploads'], summary: 'Upload chunk', parameters: [{name:'uploadId',in:'path',required:true,schema:{type:'string'}}], requestBody: { content: { 'multipart/form-data': { schema: { type: 'object', properties: { chunk: {type:'string',format:'binary'}, chunkIndex: {type:'integer'} }}}}}, responses: { '200': { description: 'Chunk accepted' }}}
      },
      '/uploads/{uploadId}/complete': {
        post: { tags: ['Uploads'], summary: 'Complete chunked upload', parameters: [{name:'uploadId',in:'path',required:true,schema:{type:'string'}}], responses: { '200': { description: 'File created' }}}
      },
      '/uploads/{uploadId}/status': {
        get: { tags: ['Uploads'], summary: 'Get upload status (for resume)', parameters: [{name:'uploadId',in:'path',required:true,schema:{type:'string'}}], responses: { '200': { description: 'Upload progress' }}}
      },
      '/search': {
        get: { tags: ['Search'], summary: 'Advanced search (full-text + fuzzy + OCR content)', parameters: [{name:'q',in:'query',schema:{type:'string'}},{name:'mime',in:'query',schema:{type:'string'}},{name:'minSize',in:'query',schema:{type:'integer'}},{name:'maxSize',in:'query',schema:{type:'integer'}},{name:'dateFrom',in:'query',schema:{type:'string'}},{name:'dateTo',in:'query',schema:{type:'string'}},{name:'tags',in:'query',schema:{type:'string'}}], responses: { '200': { description: 'Search results' }}}
      },
      '/shares': {
        post: { tags: ['Shares'], summary: 'Create share link', requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['fileId'], properties: { fileId:{type:'string'}, password:{type:'string'}, expiresIn:{type:'integer'} }}}}}, responses: { '201': { description: 'Share created' }}},
        get: { tags: ['Shares'], summary: 'List my shares', responses: { '200': { description: 'Share list' }}}
      },
      '/analytics/storage': { get: { tags: ['Analytics'], summary: 'Storage breakdown by type', responses: { '200': { description: 'Breakdown data' }}}},
      '/analytics/uploads': { get: { tags: ['Analytics'], summary: 'Upload trends (30 days)', responses: { '200': { description: 'Trend data' }}}},
    }
  },
  apis: [],
});

function setupDocs(app) {
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, { customCss: '.swagger-ui .topbar { display: none }' }));
}

module.exports = setupDocs;
