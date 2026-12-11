import { action } from '@arena/firebase-data';

function uploadMediaPhoto() {
  return action('uploadMediaPhoto', 'HTTP', {
    datasourceName: 'Arena Media Storage',
    options: {
      method: 'PUT',
      url: '/{{params.key}}',
      bodyType: 'binary',
      queryParams: {},
      headers: {},
      body: `{
        data: {{params.file}},
        filename: {{params.file?.name || 'upload.bin'}},
        contentType: {{params.file?.type || 'application/octet-stream'}},
      }`,
    },
  });
}

export default uploadMediaPhoto;
