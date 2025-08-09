import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { spawn } from 'child_process';
import path from 'path';

const app = express();
app.use(cors({ origin: '*' }));
app.use(bodyParser.json());

const PYTHON = 'python3';
const YTDLP_MODULE = '-m';
const YTDLP_NAME = 'yt_dlp';

app.post('/extract', async (req, res) => {
    const { url } = req.body;

    if (!url) {
        return res.status(400).json({ error: 'Video URL is required' });
    }

    try {
        // Detect TikTok URLs
        const isTikTok = /tiktok\.com/.test(url);
        if (isTikTok) {
            // Download TikTok video server-side and serve from /downloads
            const os = await import('os');
            const fs = await import('fs/promises');
            const tempDir = os.tmpdir();
            const fileName = `tiktok_${Date.now()}.mp4`;
            const filePath = path.join(tempDir, fileName);
            let downloadSuccess = false;
            // First, get metadata with yt-dlp -j
            let meta = {};
            await new Promise((resolve, reject) => {
                const metaArgs = [YTDLP_MODULE, YTDLP_NAME, '-j', '--no-warnings', '--no-check-certificate', url];
                const metaChild = spawn(PYTHON, metaArgs);
                let metaOutput = '';
                metaChild.stdout.on('data', (data) => { metaOutput += data.toString(); });
                metaChild.on('close', (code) => {
                    if (code === 0) {
                        try { meta = JSON.parse(metaOutput); } catch { meta = {}; }
                        resolve();
                    } else {
                        meta = {};
                        resolve();
                    }
                });
            });
            // Download video
            await new Promise((resolve, reject) => {
                const downloadArgs = [
                    YTDLP_MODULE, YTDLP_NAME,
                    url,
                    '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
                    '--merge-output-format', 'mp4',
                    '-o', filePath
                ];
                const dl = spawn(PYTHON, downloadArgs);
                dl.on('close', (code) => {
                    if (code === 0) {
                        downloadSuccess = true;
                        resolve();
                    } else {
                        downloadSuccess = false;
                        reject(new Error('yt-dlp download failed'));
                    }
                });
            }).catch(() => { });
            // Check if file exists and is non-empty
            let fileExists = false;
            try {
                const stat = await fs.stat(filePath);
                fileExists = stat.size > 0;
            } catch {
                fileExists = false;
            }
            if (!downloadSuccess || !fileExists) {
                return res.status(500).json({ error: 'Failed to download TikTok video. No valid MP4 file.' });
            }
            // Return direct backend link with metadata
            return res.json({
                title: meta.title || 'TikTok Video',
                duration: meta.duration || null,
                thumbnail: meta.thumbnail || null,
                downloadUrl: `/downloads/${fileName}`,
                format: 'mp4',
            });
        }

        // ...existing code for other platforms...
        const args = [YTDLP_MODULE, YTDLP_NAME, '-j', '--no-warnings', '--no-check-certificate', url];
        const child = spawn(PYTHON, args);

        let output = '';
        let errorOutput = '';

        child.stdout.on('data', (data) => {
            output += data.toString();
        });

        child.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });

        child.on('close', (code) => {
            if (code !== 0) {
                return res.status(500).json({ error: `yt-dlp failed with code ${code}: ${errorOutput}` });
            }

            try {
                const json = JSON.parse(output);
                // Only return direct MP4 file URLs with both video and audio
                const mp4Formats = (json.formats || []).filter(f =>
                    f.ext === 'mp4' &&
                    f.acodec !== 'none' &&
                    f.vcodec !== 'none' &&
                    f.protocol !== 'm3u8_native' &&
                    f.protocol !== 'm3u8' &&
                    f.protocol !== 'dash'
                );
                // Sort by resolution (height)
                mp4Formats.sort((a, b) => (b.height || 0) - (a.height || 0));
                const bestFormat = mp4Formats[0];
                const downloadUrl = bestFormat?.url || null;

                if (!downloadUrl) {
                    return res.status(404).json({ error: 'No direct MP4 file with both video and audio found.' });
                }

                res.json({
                    title: json.title,
                    duration: json.duration,
                    thumbnail: json.thumbnail,
                    downloadUrl,
                    format: 'mp4',
                });
            } catch (err) {
                res.status(500).json({ error: 'Failed to parse yt-dlp output' });
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Server error: ' + error.message });
    }
});

// Serve static files from temp directory for downloads, with proper Content-Type and existence check
import('os').then(os => {
    const tempDir = os.tmpdir();
    app.get('/downloads/:filename', async (req, res) => {
        const fs = await import('fs/promises');
        const pathLib = await import('path');
        const filePath = pathLib.join(tempDir, req.params.filename);
        try {
            const stat = await fs.stat(filePath);
            if (stat.size === 0) throw new Error('Empty file');
            res.setHeader('Content-Type', 'video/mp4');
            res.sendFile(filePath);
        } catch {
            res.status(404).send('File not found');
        }
    });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
    console.log(`✅ Server is running at http://0.0.0.0:${PORT}`);
});