import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Disc, Heart, Search, Star, X } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useAppTheme } from '@/context/ThemeContext';
import { type FavoriteAlbumRecord } from '@/services/musicBrainz.service';
import { getUserFavoriteAlbums } from '@/services/profile.service';
import { safeGoBack } from '@/utils/navigation';
import { INFINITE_PAGE_SIZE, isNearScrollBottom } from '@/utils/pagination';
import { formatRating } from '@/utils/rating';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - 40) / 2;

export default function FavoritesScreen() {
  const { username } = useLocalSearchParams<{ username?: string }>();
  const isVisiting = Boolean(username);
  const { colors, isDark } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [favorites, setFavorites] = useState<FavoriteAlbumRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(INFINITE_PAGE_SIZE);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (isVisiting && username) {
          const data = await getUserFavoriteAlbums({ username });
          if (active) setFavorites(data);
        } else if (user) {
          const data = await getUserFavoriteAlbums({ userId: user.id });
          if (active) setFavorites(data);
        } else {
          setFavorites([]);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isVisiting, username, user]);

  const filteredFavorites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.artist.toLowerCase().includes(q)
    );
  }, [favorites, searchQuery]);

  const avgRating = useMemo(() => {
    const rated = favorites.filter((a) => Number(a.rating) > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, a) => acc + Number(a.rating), 0);
    return sum / rated.length;
  }, [favorites]);

  const glassCardBg = isDark
    ? 'rgba(15, 15, 20, 0.44)'
    : 'rgba(255, 255, 255, 0.72)';
  const glassCardBorder = isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(9, 9, 11, 0.10)';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <LinearGradient
        colors={
          isDark
            ? [
                'rgba(244, 63, 94, 0.24)',
                'rgba(139, 92, 246, 0.16)',
                'rgba(9, 9, 11, 0.88)',
                colors.background,
              ]
            : [
                'rgba(244, 63, 94, 0.16)',
                'rgba(124, 58, 237, 0.10)',
                'rgba(255, 255, 255, 0.72)',
                colors.background,
              ]
        }
        locations={[0, 0.35, 0.75, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
        }}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 24) + 24,
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          if (visibleCount < filteredFavorites.length && isNearScrollBottom(e)) {
            setVisibleCount((prev) =>
              Math.min(filteredFavorites.length, prev + INFINITE_PAGE_SIZE)
            );
          }
        }}
      >
        <PageHeader
          title={
            isVisiting
              ? `${t('favorites.title')} (@${username})`
              : t('favorites.title')
          }
          subtitle={t('favorites.subtitle')}
          onBack={() => safeGoBack('/(tabs)/profile')}
          backLabel={t('settings.backToProfile')}
        />

        {/* Hero Banner Resumo (compacto e minimalista) */}
        <View
          style={[
            styles.heroBanner,
            {
              backgroundColor: glassCardBg,
              borderColor: isDark
                ? 'rgba(244, 63, 94, 0.30)'
                : 'rgba(244, 63, 94, 0.24)',
            },
          ]}
        >
          <View
            style={[
              styles.heroIconWrap,
              {
                backgroundColor: `${colors.rose}20`,
                borderColor: `${colors.rose}40`,
              },
            ]}
          >
            <Heart size={16} color={colors.rose} fill={colors.rose} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[styles.heroCount, { color: colors.foreground }]} numberOfLines={1}>
              {favorites.length}{' '}
              {favorites.length === 1
                ? tr('álbum favoritado')
                : tr('álbuns favoritados')}
            </Text>
            <Text style={[styles.heroSub, { color: colors.mutedForeground }]} numberOfLines={1}>
              {tr('Sua vitrine pessoal dos discos que marcaram você')}
            </Text>
          </View>
          {avgRating !== null && (
            <View
              style={[
                styles.heroAvgPill,
                {
                  backgroundColor: isDark
                    ? 'rgba(245, 158, 11, 0.16)'
                    : 'rgba(245, 158, 11, 0.12)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                },
              ]}
            >
              <Star size={11} color="#f59e0b" fill="#f59e0b" />
              <Text style={styles.heroAvgText}>{formatRating(avgRating)}</Text>
            </View>
          )}
        </View>

        {/* Barra de busca */}
        {favorites.length > 0 && (
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Search size={15} color={colors.mutedForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={tr('Filtrar por álbum ou artista...')}
              placeholderTextColor={colors.mutedForeground}
              style={[styles.searchInput, { color: colors.foreground }]}
            />
            {Boolean(searchQuery) && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                <X size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {isLoading && favorites.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : filteredFavorites.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.emptyIconHalo,
                { backgroundColor: `${colors.rose}18` },
              ]}
            >
              <Disc size={30} color={colors.rose} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {searchQuery.trim()
                ? tr('Nenhum álbum encontrado')
                : tr('Nenhum álbum favoritado ainda')}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {searchQuery.trim()
                ? tr('Tente buscar por outro título ou artista.')
                : tr('Toque no coração em qualquer álbum para montar sua coleção favorita.')}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredFavorites.slice(0, visibleCount).map((album) => (
              <TouchableOpacity
                key={album.id}
                style={[
                  styles.card,
                  {
                    width: CARD_WIDTH,
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    shadowOpacity: isDark ? 0.3 : 0.08,
                  },
                ]}
                onPress={() => router.push(`/album/${album.id}` as any)}
                activeOpacity={0.85}
              >
                <View style={styles.coverWrap}>
                  <CoverImage
                    uri={album.cover}
                    albumTitle={album.title}
                    albumArtist={album.artist}
                    style={styles.cover}
                    quality="low"
                  />
                  <View style={styles.heartBadge}>
                    <Heart size={11} color="#fff" fill="#f43f5e" />
                  </View>
                  {Number(album.rating) > 0 && (
                    <View style={styles.ratingOverlay}>
                      <Star size={10} color="#fbbf24" fill="#fbbf24" />
                      <Text style={styles.ratingOverlayText}>
                        {formatRating(Number(album.rating))}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.cardInfo}>
                  <Text
                    style={[styles.title, { color: colors.foreground }]}
                    numberOfLines={2}
                  >
                    {album.title}
                  </Text>
                  <Text
                    style={[styles.artist, { color: colors.mutedForeground }]}
                    numberOfLines={1}
                  >
                    {album.artist}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    gap: 14,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  heroIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCount: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.15,
  },
  heroSub: {
    fontSize: 11,
    lineHeight: 14,
  },
  heroAvgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroAvgText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#f59e0b',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  loadingBox: {
    minHeight: 360,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 38,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconHalo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 8,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  coverWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 1,
    borderRadius: 13,
    overflow: 'hidden',
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  heartBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(9, 9, 11, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingOverlay: {
    position: 'absolute',
    bottom: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.76)',
  },
  ratingOverlayText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  cardInfo: {
    paddingHorizontal: 3,
    paddingBottom: 2,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 17,
  },
  artist: {
    fontSize: 11.5,
    fontWeight: '500',
  },
});
