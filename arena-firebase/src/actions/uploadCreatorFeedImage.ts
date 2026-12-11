import { action } from '@arena/firebase-data';

// Uploads a Creators Feed post image to Bakery Storage under the
// creator-feed-posts/ prefix.
function uploadCreatorFeedImage() {
  return action('uploadCreatorFeedImage', 'HTTP', {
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

export default uploadCreatorFeedImage;
