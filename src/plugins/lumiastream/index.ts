import { net } from 'electron';
import is from 'electron-is';

import { createPlugin } from '@/utils';
import registerCallback, {
  SongInfo,
  SongInfoEvent,
} from '@/providers/song-info';
import { t } from '@/i18n';

type LumiaData = {
  origin: string;
  eventType: string;
  url?: string;
  videoId?: string;
  playlistId?: string;
  cover?: string | null;
  cover_url?: string | null;
  title?: string;
  artists?: string[];
  status?: string;
  progress?: number;
  duration?: number;
  album_url?: string | null;
  album?: string | null;
  views?: number;
  isPaused?: boolean;
};

export default createPlugin({
  name: () => t('plugins.lumiastream.name'),
  description: () => t('plugins.lumiastream.description'),
  restartNeeded: true,
  config: {
    enabled: false,
  },
  backend({ ipc }) {
    const port = 39231;
    const token = 'lsmedia_ytmsI7812';

    const secToMilisec = (time?: number): number | undefined =>
      time !== undefined ? Math.round(time * 1000) : undefined;

    let previousStatePaused: boolean | null | undefined = null;
    let lastVideoId: string | null = null;

    const post = (eventType: string, songInfo: SongInfo) => {
      if (!songInfo.title && !songInfo.artist) {
        return;
      }

      const data: LumiaData = {
        origin: 'youtubemusic',
        eventType,
        duration: secToMilisec(songInfo.songDuration),
        progress: secToMilisec(songInfo.elapsedSeconds),
        url: songInfo.url,
        videoId: songInfo.videoId,
        playlistId: songInfo.playlistId,
        cover: songInfo.imageSrc || null,
        cover_url: songInfo.imageSrc || null,
        album_url: songInfo.imageSrc || null,
        title: songInfo.title,
        artists: songInfo.artist ? [songInfo.artist] : [],
        status: songInfo.isPaused ? 'stopped' : 'playing',
        isPaused: songInfo.isPaused,
        album: songInfo.album || null,
        views: songInfo.views,
      };

      const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Origin': '*',
      } as const;

      const url = `http://127.0.0.1:${port}/api/media`;

      net
        .fetch(url, {
          method: 'POST',
          body: JSON.stringify({ token, data }),
          headers,
        })
        .catch((error: { code?: number; errno?: number }) => {
          if (is.dev()) {
            console.debug(
              `LumiaStream Error: '${
                error.code || error.errno || 'unknown'
              }' - Failed to connect to port ${port}`,
            );
          }
        });
    };

    ipc.on('ytmd:player-api-loaded', () =>
      ipc.send('ytmd:setup-time-changed-listener'),
    );

    registerCallback((songInfo: SongInfo, event: SongInfoEvent) => {
      if (!songInfo.title && !songInfo.artist) {
        return;
      }

      if (
        event === SongInfoEvent.VideoSrcChanged ||
        songInfo.videoId !== lastVideoId
      ) {
        lastVideoId = songInfo.videoId;
        previousStatePaused = songInfo.isPaused;
        post('switchSong', songInfo);
      } else if (
        event === SongInfoEvent.PlayOrPaused ||
        previousStatePaused !== songInfo.isPaused
      ) {
        previousStatePaused = songInfo.isPaused;
        post('playPause', songInfo);
      }
    });
  },
});

