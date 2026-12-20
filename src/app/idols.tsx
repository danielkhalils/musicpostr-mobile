import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, Star, UserCheck, X } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useAppTheme } from '@/context/ThemeContext';
import {
  type CatalogArtist,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import { getUserFollowedArtists } from '@/services/profile.service';
import { safeGoBack } from '@/utils/navigation';

const HORIZONTAL_PADDING = 14;
const CARD_INNER_PADDING = 14;
const COLUMN_GAP = 10;
const COLUMNS = 3;

export default function IdolsScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const itemWidth = Math.floor(
    (screenWidth -
      HORIZONTAL_PADDING * 2 -
      CARD_INNER_PADDING * 2 -
      4 -
      COLUMN_GAP * (COLUMNS - 1)) /
      COLUMNS
  );
  const avatarSize = Math.min(78, Math.max(60, itemWidth - 10));
  const { username } = useLocalSearchParams<{ username?: string }>();
  const isVisiting = Boolean(username);
  const { colors, isDark } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [artists, setArtists] = useState<CatalogArtist[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadArtists = useCallback(async () => {
    try {
      if (isVisiting && username) {
        const data = await getUserFollowedArtists({ username });
        setArtists(data);
      } else if (user) {
        const data = await getUserFollowedArtists({ userId: user.id });
        setArtists(data);
      } else {
        setArtists([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [isVisiting, username, user]);

  useEffect(() => {
    const unsubscribe = subscribeAlbumsUpdated(() => {
      void loadArtists();
    });
    return unsubscribe;
  }, [loadArtists]);

  useFocusEffect(
    useCallback(() => {
      void loadArtists();
    }, [loadArtists])
  );

  const filteredArtists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return artists;
    return artists.filter((a) => a.name.toLowerCase().includes(q));
  }, [artists, searchQuery]);

  const superfans = useMemo(
    () => filteredArtists.filter((a) => Boolean(a.isSuperfan)),
    [filteredArtists]
  );

  const regularIdols = useMemo(
    () => filteredArtists.filter((a) => !a.isSuperfan),
    [filteredArtists]
  );

  const totalSuperfans = useMemo(
    () => artists.filter((a) => Boolean(a.isSuperfan)).length,
    [artists]
  );

  const renderCircularArtist = (artist: CatalogArtist, showGoldBadge: boolean) => (
    <TouchableOpacity
      key={artist.id}
      style={[styles.artistCircleItem, { width: itemWidth }]}
      onPress={() => router.push(`/artist/${artist.id}` as any)}
      activeOpacity={0.82}
    >
      <View style={styles.avatarContainer}>
        {showGoldBadge ? (
          <LinearGradient
            colors={['#fde047', '#f59e0b', '#d97706']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.goldGradientRing,
              {
                width: avatarSize + 6,
                height: avatarSize + 6,
                borderRadius: (avatarSize + 6) / 2,
              },
            ]}
          >
            <View
              style={[
                styles.avatarInnerMask,
                {
                  width: avatarSize,
                  height: avatarSize,
                  borderRadius: avatarSize / 2,
                  backgroundColor: colors.card,
                },
              ]}
            >
              <CoverImage
                uri={artist.imageUrl}
                artistName={artist.name}
                style={{
                  width: avatarSize,
                  height: avatarSize,
                  borderRadius: avatarSize / 2,
                }}
                fallbackType="artist"
                quality="low"
              />
            </View>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.avatarRing,
              {
                width: avatarSize + 4,
                height: avatarSize + 4,
                borderColor: `${colors.primary}45`,
                borderWidth: 1.5,
              },
            ]}
          >
            <CoverImage
              uri={artist.imageUrl}
              artistName={artist.name}
              style={{
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize / 2,
              }}
              fallbackType="artist"
              quality="low"
            />
          </View>
        )}

        {showGoldBadge && (
          <View
            style={[
              styles.superfanCornerBadge,
              { borderColor: colors.card },
            ]}
          >
            <Star size={10} color="#09090b" fill="#09090b" />
          </View>
        )}
      </View>

      <Text
        style={[styles.artistName, { color: colors.foreground }]}
        numberOfLines={2}
      >
        {artist.name}
      </Text>
    </TouchableOpacity>
  );

  const glassCardBg = isDark
    ? 'rgba(15, 15, 20, 0.44)'
    : 'rgba(255, 255, 255, 0.72)';
  const glassCardBorder = isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(9, 9, 11, 0.10)';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Fundo ambiente contínuo com o gradiente dourado + roxo em toda a tela */}
      <LinearGradient
        colors={
          isDark
            ? [
                'rgba(245, 158, 11, 0.26)',
                'rgba(139, 92, 246, 0.18)',
                'rgba(9, 9, 11, 0.88)',
                colors.background,
              ]
            : [
                'rgba(245, 158, 11, 0.20)',
                'rgba(124, 58, 237, 0.12)',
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
      >
        <PageHeader
          title={
            isVisiting ? `${t('idols.title')} (@${username})` : t('idols.title')
          }
          subtitle={t('idols.subtitle')}
          onBack={() => safeGoBack('/(tabs)/profile')}
          backLabel={t('settings.backToProfile')}
        />

        {/* Hero Banner Resumo */}
        <View
          style={[
            styles.heroBanner,
            {
              backgroundColor: glassCardBg,
              borderColor: isDark
                ? 'rgba(245, 158, 11, 0.32)'
                : 'rgba(245, 158, 11, 0.28)',
            },
          ]}
        >
          <View
            style={[
              styles.heroIconWrap,
              {
                backgroundColor: 'rgba(245, 158, 11, 0.2)',
                borderColor: 'rgba(245, 158, 11, 0.45)',
              },
            ]}
          >
            <Star size={16} color="#f59e0b" fill="#f59e0b" />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[styles.heroCount, { color: colors.foreground }]} numberOfLines={1}>
              {artists.length}{' '}
              {artists.length === 1
                ? tr('artista seguido')
                : tr('artistas seguidos')}
            </Text>
            <Text style={[styles.heroSub, { color: colors.mutedForeground }]} numberOfLines={1}>
              {tr('Seus ídolos musicais e superfãs')}
            </Text>
          </View>
          {totalSuperfans > 0 && (
            <View
              style={[
                styles.heroSuperfanPill,
                {
                  backgroundColor: 'rgba(245, 158, 11, 0.16)',
                  borderColor: 'rgba(245, 158, 11, 0.4)',
                },
              ]}
            >
              <Star size={11} color="#f59e0b" fill="#f59e0b" />
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#f59e0b' }}>
                {totalSuperfans}
              </Text>
            </View>
          )}
        </View>

        {/* Barra de busca */}
        {artists.length > 0 && (
          <View
            style={[
              styles.searchBar,
              { backgroundColor: glassCardBg, borderColor: glassCardBorder },
            ]}
          >
            <Search size={15} color={colors.mutedForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={tr('Filtrar por nome do artista...')}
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

        {isLoading && artists.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : filteredArtists.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: glassCardBg, borderColor: glassCardBorder },
            ]}
          >
            <View
              style={[
                styles.emptyIconHalo,
                { backgroundColor: `${colors.primary}18` },
              ]}
            >
              <UserCheck size={28} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {searchQuery.trim()
                ? tr('Nenhum artista encontrado')
                : tr('Nenhum artista seguido ainda')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
              {searchQuery.trim()
                ? tr('Tente buscar por outro nome.')
                : tr('Siga seus artistas favoritos ou torne-se superfã para vê-los aqui.')}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            {/* Card Seção Superfã */}
            {superfans.length > 0 && (
              <View
                style={[
                  styles.sectionCard,
                  {
                    backgroundColor: glassCardBg,
                    borderColor: 'rgba(245, 158, 11, 0.38)',
                  },
                ]}
              >
                <View style={styles.sectionHeaderRow}>
                  <View
                    style={[
                      styles.sectionIconPill,
                      { backgroundColor: 'rgba(245, 158, 11, 0.16)' },
                    ]}
                  >
                    <Star size={14} color="#f59e0b" fill="#f59e0b" />
                  </View>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                    {tr('Superfã')}
                  </Text>
                  <View
                    style={[
                      styles.countChip,
                      { backgroundColor: 'rgba(245, 158, 11, 0.16)' },
                    ]}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#f59e0b' }}>
                      {superfans.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.circleGrid}>
                  {superfans.map((artist) => renderCircularArtist(artist, true))}
                </View>
              </View>
            )}

            {/* Card Seção Ídolos */}
            {regularIdols.length > 0 && (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: glassCardBg, borderColor: glassCardBorder },
                ]}
              >
                <View style={styles.sectionHeaderRow}>
                  <View
                    style={[
                      styles.sectionIconPill,
                      { backgroundColor: `${colors.primary}1C` },
                    ]}
                  >
                    <UserCheck size={14} color={colors.primary} />
                  </View>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                    {tr('Ídolos')}
                  </Text>
                  <View
                    style={[
                      styles.countChip,
                      { backgroundColor: colors.secondary },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '800',
                        color: colors.mutedForeground,
                      }}
                    >
                      {regularIdols.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.circleGrid}>
                  {regularIdols.map((artist) =>
                    renderCircularArtist(artist, false)
                  )}
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: HORIZONTAL_PADDING,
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
  heroSuperfanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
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
  emptyBox: {
    paddingVertical: 36,
    paddingHorizontal: 22,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconHalo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  sectionCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: CARD_INNER_PADDING,
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionIconPill: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    flex: 1,
  },
  countChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  circleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: COLUMN_GAP,
    rowGap: 16,
  },
  artistCircleItem: {
    alignItems: 'center',
    gap: 7,
  },
  avatarContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldGradientRing: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  avatarInnerMask: {
    overflow: 'hidden',
  },
  avatarRing: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  superfanCornerBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fbbf24',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistName: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 15,
  },
});
