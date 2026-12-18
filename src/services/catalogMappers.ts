import { decodeDisplayText } from '@/utils/text';
import type { CatalogAlbum, CatalogArtist } from './musicBrainz.service';

export function mapDbAlbumToCatalog(row: any): CatalogAlbum {
  return {
    id: String(row.id),
    releaseId: row.release_id || undefined,
    title: decodeDisplayText(row.title) || 'Álbum',
    cover_xl: row.cover_xl || row.cover_big || row.cover_medium || '',
    cover_big: row.cover_big || row.cover_medium || row.cover_xl || '',
    cover_medium: row.cover_medium || row.cover_big || row.cover_xl || '',
    cover_small: row.cover_small || row.cover_medium || '',
    artist: {
      id: String(row.artist_id || ''),
      name: decodeDisplayText(row.artist_name) || 'Artista',
    },
    release_date: row.release_date || '',
    record_type: row.record_type || 'album',
    genreName: row.genre_name || 'Música',
    label: row.label || 'Independente',
    communityRating: Number(row.community_rating || 0),
    totalReviews: Number(row.total_reviews || 0),
    listenersCount: Number(row.listeners_count || 0),
    listenedByMe: false,
    isFavorite: false,
    tracks: { data: [] },
    reviews: [],
  };
}

export function mapDbArtistToCatalog(row: any): CatalogArtist {
  return {
    id: String(row.id),
    name: decodeDisplayText(row.name) || 'Artista',
    imageUrl: row.image_url || row.banner_url || '',
    genre: row.genre || 'Artista',
    nbFans: Number(row.nb_fans || 0),
    country: row.country || '',
    type: row.type || 'Artista',
  };
}
