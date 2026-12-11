import { action } from '@arena/firebase-data';

// Uploads a video (or thumbnail) file to Bakery Storage under the
// partner-program-videos/ prefix. Reuse for both video and thumbnail files.
function uploadPartnerProgramVideo() {
  return action('uploadPartnerProgramVideo', 'HTTP', {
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

export default uploadPartnerProgramVideo;
