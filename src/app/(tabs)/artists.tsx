import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { router } from 'expo-router';
import {
  Search,
  Disc,
  Mic,
  Music,
  Award,
  X,
  Radio,
  Layers,
  Building2,
  Users,
  ChevronDown,
} from 'lucide-react-native';
import {
  searchUsersByUsername,
  type UserSearchResult,
} from '@/services/profile.service';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { AppEvents } from '@/services/storage';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';
import {
  type CatalogArtist,
  type CatalogAlbum,
  type CatalogTrack,
  searchAlbumsInMusicBrainz,
  searchArtistsInMusicBrainz,
  searchTracksInMusicBrainz,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  getFeaturedArtistsFromSupabase,
  getPopularAlbumsFromSupabase,
  getTopTracksFromSupabase,
  getGenresFromSupabase,
  getRecordLabelsFromSupabase,
  searchCatalogInSupabase,
  getFollowedArtistIdsFromSupabase,
  toggleFollowArtistInSupabase,
  type GenreRecord,
  type RecordLabelRecord,
} from '@/services/catalog.service';
import { safeSemanticKey } from '@/utils/text';
import { showDynamicToast } from '@/context/ToastContext';
import { CoverImage } from '@/components/CoverImage';
import { RecordLabelLogo } from '@/components/RecordLabelLogo';
import { PageHeader } from '@/components/PageHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type SearchCategory =
  | 'all'
  | 'user'
  | 'artist'
  | 'track'
  | 'album'
  | 'ep'
  | 'genre'
  | 'label';

export default function GlobalSearchScreen() {
  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<SearchCategory>('all');
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [initialArtists, setInitialArtists] = useState<CatalogArtist[]>([]);
  const [initialReleases, setInitialReleases] = useState<CatalogAlbum[]>([]);
  const [initialTracks, setInitialTracks] = useState<CatalogTrack[]>([]);
  const [musicGenres, setMusicGenres] = useState<GenreRecord[]>([]);
  const [recordLabels, setRecordLabels] = useState<RecordLabelRecord[]>([]);

  const [artists, setArtists] = useState<CatalogArtist[]>([]);
  const [releases, setReleases] = useState<CatalogAlbum[]>([]);
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [matchedUsers, setMatchedUsers] = useState<UserSearchResult[]>([]);
  const [visibleUsersCount, setVisibleUsersCount] = useState<number>(10);

  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const artistsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const handleTabBarScroll = useTabBarScroll();

  useEffect(() => {
    return AppEvents.on('musicpostr:tab-scroll-top:artists', () => {
      artistsScrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      const [dbArtists, dbAlbums, dbTracks, dbGenres, dbLabels] = await Promise.all([
        getFeaturedArtistsFromSupabase(15),
        getPopularAlbumsFromSupabase(24),
        getTopTracksFromSupabase(15),
        getGenresFromSupabase(),
        getRecordLabelsFromSupabase(),
      ]);
      if (!active) return;
      const normSimple = (v: string) =>
        String(v || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');

      const seenArt = new Set<string>();
      const uniqueInitArtists = dbArtists.filter((a) => {
        const k = normSimple(a.name);
        if (!k || seenArt.has(k)) return false;
        seenArt.add(k);
        return true;
      });
      const seenAlb = new Set<string>();
      const uniqueInitAlbums = dbAlbums.filter((a) => {
        const k = `${normSimple(a.title)}::${normSimple(a.artist?.name || '')}`;
        if (!a.title || seenAlb.has(k)) return false;
        seenAlb.add(k);
        return true;
      });
      const seenTr = new Set<string>();
      const uniqueInitTracks = dbTracks.filter((trItem) => {
        const k = `${normSimple(trItem.title)}::${normSimple(trItem.artist?.name || '')}`;
        if (!trItem.title || seenTr.has(k)) return false;
        seenTr.add(k);
        return true;
      });

      setInitialArtists(uniqueInitArtists);
      setInitialReleases(uniqueInitAlbums);
      setInitialTracks(uniqueInitTracks);
      setMusicGenres(dbGenres);
      setRecordLabels(dbLabels);
      setArtists(uniqueInitArtists);
      setReleases(uniqueInitAlbums);
      setTracks(uniqueInitTracks);
      setIsInitialLoading(false);
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadFollowed = async () => {
      if (!user) {
        if (active) setFollowedIds([]);
        return;
      }
      const ids = await getFollowedArtistIdsFromSupabase(user.id);
      if (active) setFollowedIds(ids);
    };
    loadFollowed();
    const unsubscribe = subscribeAlbumsUpdated(() => {
      loadFollowed();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user]);

  const handleToggleFollow = async (artist: CatalogArtist) => {
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const currentlyFollowing = followedIds.includes(artist.id);
    setFollowedIds((prev) =>
      currentlyFollowing ? prev.filter((id) => id !== artist.id) : [...prev, artist.id]
    );
    await toggleFollowArtistInSupabase(user.id, artist, currentlyFollowing);
    showDynamicToast({
      title: currentlyFollowing ? tr('Deixou de seguir') : tr('Seguindo artista'),
      subtitle: artist.name,
      type: currentlyFollowing ? 'info' : 'success',
      imageUri: artist.imageUrl || undefined,
    });
  };

  const handleSelectGenre = (genre: string) => {
    if (selectedGenre === genre) {
      setSelectedGenre(null);
      setSearchQuery('');
    } else {
      setSelectedGenre(genre);
      setSelectedLabel(null);
      setSearchQuery(genre);
    }
  };

  const handleSelectLabel = (label: string) => {
    router.push(`/label/${encodeURIComponent(label)}` as any);
  };

  useEffect(() => {
    let isMounted = true;
    const trimmed = searchQuery.trim();
    const isAtUserQuery = trimmed.startsWith('@');
    const shouldSearchUsers = activeCategory === 'user' || isAtUserQuery;

    if (shouldSearchUsers) {
      setIsLoading(true);
      const timer = setTimeout(async () => {
        try {
          const results = await searchUsersByUsername(trimmed, 40);
          if (isMounted) {
            const seenUsernames = new Set<string>();
            const dedupUsers = results.filter((u) => {
              const key = u.username.toLowerCase().trim();
              if (!key || seenUsernames.has(key)) return false;
              seenUsernames.add(key);
              return true;
            });
            setMatchedUsers(dedupUsers);
            setVisibleUsersCount(10);
          }
        } finally {
          if (isMounted) setIsLoading(false);
        }
      }, 200);
      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    }

    if (!trimmed) {
      setArtists(initialArtists);
      setReleases(initialReleases);
      setTracks(initialTracks);
      setMatchedUsers([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const timer = setTimeout(async () => {
      try {
        const shouldSearchArtists =
          activeCategory === 'all' ||
          activeCategory === 'artist' ||
          activeCategory === 'genre' ||
          activeCategory === 'label';
        const shouldSearchReleases =
          activeCategory === 'all' ||
          activeCategory === 'album' ||
          activeCategory === 'ep' ||
          activeCategory === 'genre';
        const shouldSearchTracks =
          activeCategory === 'all' || activeCategory === 'track';

        const [dbLocal, artistRes, albumRes, trackRes] = await Promise.all([
          searchCatalogInSupabase(trimmed),
          shouldSearchArtists
            ? searchArtistsInMusicBrainz(trimmed, 14, 0)
            : Promise.resolve({ artists: [] as CatalogArtist[], total: 0 }),
          shouldSearchReleases
            ? searchAlbumsInMusicBrainz(trimmed, 18, 0)
            : Promise.resolve({ albums: [] as CatalogAlbum[], total: 0 }),
          shouldSearchTracks
            ? searchTracksInMusicBrainz(trimmed, 10)
            : Promise.resolve([] as CatalogTrack[]),
        ]);

        if (!isMounted) return;

        const normKey = (val: string) => {
          const stripped = String(val || '')
            .replace(/\s*\([^)]*(?:deluxe|remaster|edition|version|explicit|clean|bonus)[^)]*\)/gi, '')
            .trim();
          return safeSemanticKey(stripped || val);
        };

        // Mesclar artistas oficiais sem duplicatas (por ID e por nome normalizado)
        // Prioriza resultados validados com obras publicadas (`artistRes.artists`)
        const artistByName = new Map<string, CatalogArtist>();
        const artistIds = new Set<string>();
        const pushArtist = (a: CatalogArtist) => {
          const nameKey = normKey(a.name);
          if (!nameKey || artistIds.has(a.id) || artistByName.has(nameKey)) return;
          artistIds.add(a.id);
          artistByName.set(nameKey, a);
        };
        artistRes.artists.forEach(pushArtist);
        dbLocal.artists
          .filter((a) => Boolean(a.name && (a.nbFans > 0 || a.imageUrl || a.genre !== 'Artista')))
          .forEach(pushArtist);
        setArtists(Array.from(artistByName.values()));

        // Mesclar álbuns / EPs sem duplicatas (por ID e por título+artista normalizado)
        const releaseByKey = new Map<string, CatalogAlbum>();
        const releaseIds = new Set<string>();
        const pushRelease = (r: CatalogAlbum) => {
          const rKey = `${normKey(r.title)}::${normKey(r.artist?.name || '')}`;
          if (!r.title || releaseIds.has(r.id) || (rKey !== '::' && releaseByKey.has(rKey))) {
            return;
          }
          releaseIds.add(r.id);
          releaseByKey.set(rKey, r);
        };
        dbLocal.albums.forEach(pushRelease);
        albumRes.albums.forEach(pushRelease);
        setReleases(Array.from(releaseByKey.values()));

        // Mesclar músicas sem duplicatas (por ID e por título+artista normalizado)
        const trackByKey = new Map<string, CatalogTrack>();
        const trackIds = new Set<string>();
        const pushTrack = (trItem: CatalogTrack) => {
          const tKey = `${normKey(trItem.title)}::${normKey(trItem.artist?.name || '')}`;
          if (!trItem.title || trackIds.has(trItem.id) || (tKey !== '::' && trackByKey.has(tKey))) {
            return;
          }
          trackIds.add(trItem.id);
          trackByKey.set(tKey, trItem);
        };
        dbLocal.tracks.forEach(pushTrack);
        trackRes.forEach(pushTrack);
        setTracks(Array.from(trackByKey.values()));
      } catch {
        // ignore network errors
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }, 260);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [searchQuery, activeCategory, initialArtists, initialReleases, initialTracks]);

  const filteredAlbums = releases.filter((r) => r.record_type === 'album');
  const filteredEps = releases.filter((r) => r.record_type === 'ep');

  const isAtUserSearch = searchQuery.trim().startsWith('@');
  const showUsers =
    (activeCategory === 'user' || isAtUserSearch) && matchedUsers.length > 0;
  const showArtists =
    !isAtUserSearch &&
    (activeCategory === 'all' ||
      activeCategory === 'artist' ||
      activeCategory === 'genre' ||
      activeCategory === 'label') &&
    artists.length > 0;
  const showTracks =
    !isAtUserSearch &&
    (activeCategory === 'all' || activeCategory === 'track') &&
    tracks.length > 0;
  const showAlbums =
    !isAtUserSearch &&
    (activeCategory === 'all' || activeCategory === 'album') &&
    (activeCategory === 'album'
      ? releases.length > 0
      : filteredAlbums.length > 0);
  const showEps =
    !isAtUserSearch &&
    (activeCategory === 'all' || activeCategory === 'ep') &&
    filteredEps.length > 0;
  const showGenres =
    !isAtUserSearch &&
    (activeCategory === 'all' || activeCategory === 'genre');
  const showLabels =
    !isAtUserSearch &&
    (activeCategory === 'all' || activeCategory === 'label');

  const hasAnyResult =
    showUsers ||
    showArtists ||
    showTracks ||
    showAlbums ||
    showEps ||
    showGenres ||
    showLabels;

  const albumsToRender =
    activeCategory === 'album'
      ? filteredAlbums.length > 0
        ? filteredAlbums
        : releases
      : filteredAlbums;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleGenres =
    normalizedSearch && !selectedGenre
      ? musicGenres.filter((g) => g.name.toLowerCase().includes(normalizedSearch))
      : musicGenres;
  const visibleLabels =
    normalizedSearch && !selectedLabel
      ? recordLabels.filter(
          (l) =>
            l.name.toLowerCase().includes(normalizedSearch) ||
            l.desc.toLowerCase().includes(normalizedSearch)
        )
      : recordLabels;

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const [dbArtists, dbAlbums, dbTracks] = await Promise.all([
        getFeaturedArtistsFromSupabase(24),
        getPopularAlbumsFromSupabase(24),
        getTopTracksFromSupabase(20),
      ]);
      setInitialArtists(dbArtists);
      setInitialReleases(dbAlbums);
      setInitialTracks(dbTracks);
      setArtists(dbArtists);
      setReleases(dbAlbums);
      setTracks(dbTracks);
    } finally {
      setRefreshing(false);
    }
  };

  if (isInitialLoading && artists.length === 0 && releases.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      ref={artistsScrollRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        { paddingTop: Math.max(insets.top, 16) },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={handleTabBarScroll}
      scrollEventThrottle={32}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {/* Título Principal da Página */}
      <PageHeader title={t('search.title')} />
      {/* Barra de pesquisa e Filtros no topo (Sem sessão de introdução) */}
      <View style={styles.topFilterBar}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Search size={18} color={colors.mutedForeground} />
          <TextInput
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.mutedForeground}
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              if (text.trim().startsWith('@') && activeCategory !== 'user') {
                setActiveCategory('user');
              }
              if (!text) {
                setSelectedGenre(null);
                setSelectedLabel(null);
              }
            }}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setSelectedGenre(null);
                setSelectedLabel(null);
              }}
            >
              <X size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
        </View>

        {/* Indicador de carregamento logo abaixo do campo de busca */}
        {isLoading && Boolean(searchQuery.trim()) && (
          <View
            style={[
              styles.searchLoadingBar,
              {
                backgroundColor: colors.card,
                borderColor: `${colors.primary}35`,
              },
            ]}
          >
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.searchLoadingText, { color: colors.mutedForeground }]}>
              {tr('Buscando resultados...')}
            </Text>
          </View>
        )}

        {/* Abas / Filtros de Categoria */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
        >
          {(
            [
              { key: 'all', label: t('search.tab.all') },
              { key: 'user', label: `@ ${t('search.tab.users')}` },
              { key: 'artist', label: t('search.tab.artists') },
              { key: 'track', label: t('album.tracks') },
              { key: 'album', label: t('search.tab.albums') },
              { key: 'ep', label: 'EPs' },
              { key: 'genre', label: t('album.genre') },
              { key: 'label', label: t('search.tab.labels') },
            ] as const
          ).map((cat) => {
            const active = activeCategory === cat.key;
            return (
              <TouchableOpacity
                key={cat.key}
                onPress={() => setActiveCategory(cat.key)}
                style={[
                  styles.categoryChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                activeOpacity={0.8}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? '#fff' : colors.foreground,
                  }}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !hasAnyResult ? (
        <View style={styles.emptyBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
            {tr('Pesquisando no catálogo...')}
          </Text>
        </View>
      ) : !hasAnyResult ? (
        <View style={styles.emptyBox}>
          <Search size={36} color={colors.mutedForeground} />
          <Text
            style={{
              color: colors.mutedForeground,
              fontSize: 13,
              textAlign: 'center',
            }}
          >
            {`Nenhum resultado encontrado para "${searchQuery}".`}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 20 }}>
          {/* 0. Usuários (@username) */}
          {showUsers && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Users size={17} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                  {tr(`Usuários (${matchedUsers.length})`)}
                </Text>
              </View>
              <View style={{ gap: 10 }}>
                {matchedUsers.slice(0, visibleUsersCount).map((u) => (
                  <TouchableOpacity
                    key={u.id}
                    onPress={() => router.push(`/user/${u.username}` as any)}
                    activeOpacity={0.85}
                    style={[
                      styles.userSearchCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <CoverImage
                      uri={u.avatar}
                      style={styles.userSearchAvatar}
                      fallbackType="artist"
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: colors.foreground,
                        }}
                        numberOfLines={1}
                      >
                        {u.name}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.primary,
                        }}
                        numberOfLines={1}
                      >
                        @{u.username}
                      </Text>
                      {Boolean(u.bio) && (
                        <Text
                          style={{ fontSize: 11.5, color: colors.mutedForeground }}
                          numberOfLines={1}
                        >
                          {u.bio}
                        </Text>
                      )}
                    </View>
                    <View
                      style={[
                        styles.userSearchBtn,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: colors.foreground,
                        }}
                      >
                        {tr('Ver Perfil')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
                {visibleUsersCount < matchedUsers.length && (
                  <TouchableOpacity
                    onPress={() =>
                      setVisibleUsersCount((prev) =>
                        Math.min(matchedUsers.length, prev + 10)
                      )
                    }
                    activeOpacity={0.85}
                    style={[
                      styles.loadMoreUsersBtn,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <ChevronDown size={15} color={colors.primary} />
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        color: colors.primary,
                      }}
                    >
                      {tr(`Ver mais usuários (+${Math.min(10, matchedUsers.length - visibleUsersCount)})`)}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* 1. Artistas em alta */}
          {showArtists && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Mic size={17} color={colors.amber} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {searchQuery
                    ? `${t('search.tab.artists')} (${artists.length})`
                    : t('search.trendingArtists')}
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {artists
                  .slice(0, activeCategory === 'artist' ? 24 : 6)
                  .map((artist) => {
                    const isFollowing = followedIds.includes(artist.id);
                    return (
                      <View
                        key={artist.id}
                        style={[
                          styles.itemRowCard,
                          {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.itemLeftTouch}
                          onPress={() =>
                            router.push(`/artist/${artist.id}` as any)
                          }
                          activeOpacity={0.85}
                        >
                          <CoverImage
                            uri={artist.imageUrl}
                            artistName={artist.name}
                            style={[styles.thumb, { borderRadius: 999 }]}
                            fallbackType="artist"
                            quality="low"
                          />
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.itemTitle,
                                { color: colors.foreground },
                              ]}
                            >
                              {artist.name}
                            </Text>
                            <Text
                              style={[
                                styles.itemSubtitle,
                                { color: colors.mutedForeground },
                              ]}
                              numberOfLines={1}
                            >
                              {tr('Artista •')} {tr(artist.genre || 'Oficial')}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleToggleFollow(artist)}
                          style={[
                            styles.followBtn,
                            {
                              backgroundColor: isFollowing
                                ? colors.primary
                                : colors.secondary,
                              borderColor: isFollowing
                                ? colors.primary
                                : colors.border,
                            },
                          ]}
                        >
                          <Award
                            size={12}
                            color={isFollowing ? '#fff' : colors.foreground}
                          />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: isFollowing ? '#fff' : colors.foreground,
                            }}
                          >
                            {isFollowing ? tr('Seguindo') : tr('Seguir')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
              </View>
            </View>
          )}

          {/* 2. Musicas em alta */}
          {showTracks && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Music size={17} color={colors.emerald} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {searchQuery
                    ? tr(`Músicas (${tracks.length})`)
                    : tr('Musicas em alta')}
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {tracks
                  .slice(0, activeCategory === 'track' ? 24 : 6)
                  .map((track) => (
                    <TouchableOpacity
                      key={track.id}
                      style={[
                        styles.itemRowCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                      onPress={() =>
                        router.push(
                          track.album?.id
                            ? (`/album/${track.album.id}` as any)
                            : (`/artist/${track.artist?.id || ''}` as any)
                        )
                      }
                      activeOpacity={0.85}
                    >
                      <CoverImage
                        uri={track.album?.cover_medium}
                        albumTitle={track.album?.title || track.title}
                        albumArtist={track.artist?.name}
                        style={styles.thumb}
                        quality="low"
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.itemTitle,
                            { color: colors.foreground },
                          ]}
                        >
                          {track.title}
                        </Text>
                        <Text
                          style={[
                            styles.itemSubtitle,
                            { color: colors.mutedForeground },
                          ]}
                        >
                          {tr('Música •')} {track.artist?.name} • {track.album?.title}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.primary,
                        }}
                      >
                        {tr('Ouvir →')}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>
            </View>
          )}

          {/* 3. Álbuns */}
          {showAlbums && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Disc size={17} color={colors.primary} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {searchQuery
                    ? `${t('search.tab.albums')} (${albumsToRender.length})`
                    : t('search.featuredAlbums')}
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {albumsToRender
                  .slice(0, activeCategory === 'album' ? 24 : 6)
                  .map((album) => (
                    <TouchableOpacity
                      key={album.id}
                      style={[
                        styles.itemRowCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                      onPress={() => router.push(`/album/${album.id}` as any)}
                      activeOpacity={0.85}
                    >
                      <CoverImage
                        uri={album.cover_medium || album.cover_big}
                        albumTitle={album.title}
                        albumArtist={album.artist?.name}
                        style={styles.thumb}
                        quality="low"
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.itemTitle,
                            { color: colors.foreground },
                          ]}
                        >
                          {album.title}
                        </Text>
                        <Text
                          style={[
                            styles.itemSubtitle,
                            { color: colors.mutedForeground },
                          ]}
                        >
                          {tr('Álbum •')} {album.artist?.name} •{' '}
                          {album.release_date?.substring(0, 4) || '2025'}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.primary,
                        }}
                      >
                        {tr('Ver álbum →')}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>
            </View>
          )}

          {/* 4. EPS em alta */}
          {showEps && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Radio size={17} color={colors.primary} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {searchQuery ? `EPs (${filteredEps.length})` : tr('EPS em alta')}
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {filteredEps.slice(0, 6).map((ep) => (
                  <TouchableOpacity
                    key={ep.id}
                    style={[
                      styles.itemRowCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => router.push(`/album/${ep.id}` as any)}
                    activeOpacity={0.85}
                  >
                    <CoverImage
                      uri={ep.cover_medium || ep.cover_big}
                      albumTitle={ep.title}
                      albumArtist={ep.artist?.name}
                      style={styles.thumb}
                      quality="low"
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.itemTitle, { color: colors.foreground }]}
                      >
                        {ep.title}
                      </Text>
                      <Text
                        style={[
                          styles.itemSubtitle,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        EP • {ep.artist?.name}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: colors.primary,
                      }}
                    >
                      {tr('Ver EP →')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* 5. Gênero Musical (antes de Buscar por gravadora) */}
          {showGenres && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Layers size={17} color={colors.primary} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {tr('Gênero musical')}
                </Text>
              </View>

              {activeCategory === 'genre' ? (
                <View style={styles.wrappedChipsGrid}>
                  {visibleGenres.map((item) => {
                    const isSelected = selectedGenre === item.name;
                    return (
                      <TouchableOpacity
                        key={item.name}
                        onPress={() => handleSelectGenre(item.name)}
                        style={[
                          styles.genreChip,
                          {
                            backgroundColor: isSelected
                              ? colors.primary
                              : colors.card,
                            borderColor: isSelected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.genreEmoji}>{item.emoji}</Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: isSelected ? '#fff' : colors.foreground,
                          }}
                        >
                          {item.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScrollRow}
                >
                  {visibleGenres.map((item) => {
                    const isSelected = selectedGenre === item.name;
                    return (
                      <TouchableOpacity
                        key={item.name}
                        onPress={() => handleSelectGenre(item.name)}
                        style={[
                          styles.genreChip,
                          {
                            backgroundColor: isSelected
                              ? colors.primary
                              : colors.card,
                            borderColor: isSelected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.genreEmoji}>{item.emoji}</Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: isSelected ? '#fff' : colors.foreground,
                          }}
                        >
                          {item.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}

          {/* 6. Buscar por gravadora (ao final da página) */}
          {showLabels && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Building2 size={17} color={colors.amber} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {tr('Buscar por gravadora')}
                </Text>
              </View>

              {activeCategory === 'label' ? (
                <View style={styles.labelsGrid}>
                  {visibleLabels.map((item) => {
                    const isSelected = selectedLabel === item.name;
                    return (
                      <TouchableOpacity
                        key={item.name}
                        onPress={() => handleSelectLabel(item.name)}
                        style={[
                          styles.labelCard,
                          styles.labelCardGrid,
                          {
                            backgroundColor: isSelected
                              ? `${colors.primary}22`
                              : colors.card,
                            borderColor: isSelected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <View style={styles.labelHeaderRow}>
                          <RecordLabelLogo name={item.name} size={28} />
                          <View style={{ flex: 1, gap: 1 }}>
                            <Text
                              style={[
                                styles.labelCardTitle,
                                {
                                  color: isSelected
                                    ? colors.primary
                                    : colors.foreground,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {item.name}
                            </Text>
                            {Boolean(item.desc) && (
                              <Text
                                style={[
                                  styles.labelCardDesc,
                                  { color: colors.mutedForeground },
                                ]}
                                numberOfLines={1}
                              >
                                {item.desc}
                              </Text>
                            )}
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScrollRow}
                >
                  {visibleLabels.map((item) => {
                    const isSelected = selectedLabel === item.name;
                    return (
                      <TouchableOpacity
                        key={item.name}
                        onPress={() => handleSelectLabel(item.name)}
                        style={[
                          styles.labelCard,
                          {
                            backgroundColor: isSelected
                              ? `${colors.primary}22`
                              : colors.card,
                            borderColor: isSelected
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <View style={styles.labelHeaderRow}>
                          <RecordLabelLogo name={item.name} size={28} />
                          <View style={{ gap: 1, maxWidth: 160 }}>
                            <Text
                              style={[
                                styles.labelCardTitle,
                                {
                                  color: isSelected
                                    ? colors.primary
                                    : colors.foreground,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {item.name}
                            </Text>
                            {Boolean(item.desc) && (
                              <Text
                                style={[
                                  styles.labelCardDesc,
                                  { color: colors.mutedForeground },
                                ]}
                                numberOfLines={1}
                              >
                                {item.desc}
                              </Text>
                            )}
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 110,
    gap: 16,
  },
  pageHeaderBlock: {
    paddingVertical: 2,
    marginBottom: -4,
  },
  mainPageTitle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  topFilterBar: {
    gap: 12,
    marginBottom: 4,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  searchLoadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchLoadingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  categoriesRow: {
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipsScrollRow: {
    gap: 8,
    paddingVertical: 2,
  },
  genreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  genreEmoji: {
    fontSize: 13,
  },
  labelCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 3,
  },
  labelCardGrid: {
    width: '48.5%',
  },
  wrappedChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  labelsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  labelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  labelCardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  labelCardDesc: {
    fontSize: 10.5,
  },
  emptyBox: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  itemRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  itemLeftTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  itemSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  followBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
  },
  userSearchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  userSearchAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  userSearchBtn: {
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreUsersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
  },
});
