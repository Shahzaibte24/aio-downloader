# Node.js Express Video Extractor Backend

This backend provides an API endpoint to extract direct video URLs and metadata from social media links (YouTube, TikTok, Instagram, Facebook, etc.) using yt-dlp.

## Features
- POST `/api/extract` with `{ url }` in the body to get video info and direct download URL.
- Uses yt-dlp for robust extraction.

## Setup
1. Install dependencies:
   ```sh
   npm install
   ```
2. Start the server:
   ```sh
   node index.js
   ```

## Example Request
```
POST /api/extract
Content-Type: application/json

{
  "url": "https://www.youtube.com/watch?v=..."
}
```

## Example Response
```
{
  "title": "...",
  "duration": "...",
  "thumbnail": "...",
  "downloadUrl": "...",
  "format": "..."
}
```

---

**Note:** This project requires yt-dlp to be installed and available in your system PATH. See https://github.com/yt-dlp/yt-dlp for installation instructions.
