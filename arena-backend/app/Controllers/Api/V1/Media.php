<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

final class Media extends ResourceController
{
    protected $format = 'json';

    private const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

    private const MIME_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    /**
     * Upload a small, verified raster image for approved community/creator content.
     * SVG and arbitrary binary files are deliberately rejected to prevent script uploads.
     */
    public function uploadImage()
    {
        $uid = (int) $this->request->getHeaderLine('X-Arena-Authenticated-User');
        $throttler = service('throttler');
        $limitKey = 'arena_media_' . hash('sha256', (string) $uid);
        if ($throttler->check($limitKey, 20, 3600) === false) {
            return $this->response->setStatusCode(429)->setHeader('Retry-After', (string) max(1, (int) $throttler->getTokenTime()))
                ->setJSON(['error' => 'upload_rate_limited', 'message' => 'Image upload limit reached. Please try again later.']);
        }

        $file = $this->request->getFile('file');
        if (!$file || !$file->isValid() || $file->hasMoved()) {
            return $this->failValidationErrors('Choose an image file to upload.');
        }
        if ($file->getSize() < 1 || $file->getSize() > self::MAX_IMAGE_BYTES) {
            return $this->failValidationErrors('Images must be smaller than 4 MB.');
        }

        $tempPath = $file->getTempName();
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($tempPath);
        if (!is_string($mime) || !isset(self::MIME_EXTENSIONS[$mime])) {
            return $this->failValidationErrors('Only JPEG, PNG, WebP and GIF images are accepted.');
        }

        $dimensions = @getimagesize($tempPath);
        if (!$dimensions || empty($dimensions[0]) || empty($dimensions[1]) ||
            (int) $dimensions[0] > 6000 || (int) $dimensions[1] > 6000 ||
            ((int) $dimensions[0] * (int) $dimensions[1]) > 24000000) {
            return $this->failValidationErrors('The image is invalid or its dimensions are too large.');
        }

        $directory = WRITEPATH . 'uploads' . DIRECTORY_SEPARATOR . 'media';
        if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
            log_message('error', 'Arena media upload directory could not be created.');
            return $this->failServerError('Image storage is temporarily unavailable.');
        }

        try {
            $key = bin2hex(random_bytes(24)) . '.' . self::MIME_EXTENSIONS[$mime];
            $file->move($directory, $key, false);
            $storedPath = $directory . DIRECTORY_SEPARATOR . $key;
            if (!is_file($storedPath)) {
                throw new \RuntimeException('Uploaded image was not written to persistent storage.');
            }
            @chmod($storedPath, 0640);

            $origin = rtrim((string) (getenv('ARENA_API_BASE_URL') ?: 'https://api.arenaleague.in'), '/');
            $base = str_ends_with($origin, '/api/v1') ? $origin : $origin . '/api/v1';
            $url = $base . '/media/images/' . $key;

            return $this->respondCreated([
                'success' => true,
                'key' => $key,
                'url' => $url,
                'content_type' => $mime,
                'size_bytes' => (int) filesize($storedPath),
                'width' => (int) $dimensions[0],
                'height' => (int) $dimensions[1],
            ]);
        } catch (\Throwable $e) {
            log_message('error', 'Arena media upload failed: ' . $e->getMessage());
            return $this->failServerError('Could not store the image. Please retry.');
        }
    }

    /**
     * Serve only generated file keys and re-check the actual file type before
     * returning bytes. Public posts use these URLs, so only raster images live here.
     */
    public function showImage(string $key)
    {
        if (!preg_match('/^[a-f0-9]{48}\.(?:jpg|png|webp|gif)$/', $key)) {
            return $this->failNotFound('Image not found.');
        }

        $path = WRITEPATH . 'uploads' . DIRECTORY_SEPARATOR . 'media' . DIRECTORY_SEPARATOR . $key;
        if (!is_file($path) || !is_readable($path)) {
            return $this->failNotFound('Image not found.');
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($path);
        if (!is_string($mime) || !isset(self::MIME_EXTENSIONS[$mime]) ||
            self::MIME_EXTENSIONS[$mime] !== pathinfo($key, PATHINFO_EXTENSION)) {
            return $this->failNotFound('Image not found.');
        }

        $content = file_get_contents($path);
        if ($content === false) {
            return $this->failServerError('Could not read image.');
        }

        return $this->response
            ->setStatusCode(200)
            ->setHeader('Content-Type', $mime)
            ->setHeader('Content-Length', (string) strlen($content))
            ->setHeader('X-Content-Type-Options', 'nosniff')
            ->setHeader('Cache-Control', 'public, max-age=86400, immutable')
            ->setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
            ->setBody($content);
    }
}
