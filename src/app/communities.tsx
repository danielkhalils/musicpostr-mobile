import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, Users, X } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import {
  getAlbumCommunitiesFromSupabase,
  type AlbumCommunitySummary,
} from '@/services/catalog.service';
import { safeGoBack } from '@/utils/navigation';

export default function AllCommunitiesScreen() {
  const { colors } = useAppTheme();
  const { tr } = useSettings();
  const insets = useSafeAreaInsets();

  const [communities, setCommunities] = useState<AlbumCommunitySummary[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCommunities = useCallback(async () => {
    try {
      const list = await getAlbumCommunitiesFromSupabase(200);
      setCommunities(list);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCommunities();
  }, [loadCommunities]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadCommunities();
    } finally {
      setRefreshing(false);
    }
  }, [loadCommunities]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return communities;
    return communities.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.artistName.toLowerCase().includes(q)
    );
  }, [communities, searchTerm]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <FlatList
        data={isLoading ? [] : filtered}
        keyExtractor={(item) => item.albumId}
        numColumns={4}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 24) + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            <PageHeader
              title={tr('Comunidades dos álbuns')}
              subtitle={tr(
                `${communities.length} ${
                  communities.length === 1 ? 'comunidade ativa' : 'comunidades ativas'
                }`
              )}
              onBack={() => safeGoBack('/(tabs)/reviews')}
              backLabel={tr('Comunidades')}
            />

            <View
              style={[
                styles.searchBar,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Search size={16} color={colors.mutedForeground} />
              <TextInput
                value={searchTerm}
                onChangeText={setSearchTerm}
                placeholder={tr('Buscar comunidade por álbum ou artista...')}
                placeholderTextColor={colors.mutedForeground}
                style={[styles.searchInput, { color: colors.foreground }]}
              />
              {Boolean(searchTerm) && (
                <TouchableOpacity onPress={() => setSearchTerm('')} hitSlop={8}>
                  <X size={15} color={colors.mutedForeground} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Users size={30} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                {searchTerm.trim()
                  ? tr('Nenhuma comunidade encontrada para essa busca.')
                  : tr('Nenhuma comunidade de álbum criada ainda.')}
              </Text>
            </View>
          )
        }
        renderItem={({ item: alb }) => (
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: '/community/[albumId]',
                params: {
                  albumId: alb.albumId,
                  title: alb.title,
                  artist: alb.artistName,
                  cover: alb.cover,
                },
              } as any)
            }
            style={styles.circleCommunityItem}
            activeOpacity={0.82}
          >
            <View
              style={[
                styles.circleCommunityRing,
                { borderColor: `${colors.primary}70`, backgroundColor: colors.card },
              ]}
            >
              <CoverImage
                uri={alb.cover}
                style={styles.circleCommunityCover}
                quality="thumb"
                albumTitle={alb.title}
                albumArtist={alb.artistName}
              />
            </View>
            <Text
              style={[styles.circleCommunityTitle, { color: colors.foreground }]}
              numberOfLines={2}
            >
              {alb.title}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
  },
  headerWrap: {
    gap: 12,
    marginBottom: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    padding: 0,
  },
  gridRow: {
    justifyContent: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  circleCommunityItem: {
    flex: 1,
    maxWidth: '23%',
    alignItems: 'center',
    gap: 6,
  },
  circleCommunityRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    padding: 2.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCommunityCover: {
    width: '100%',
    height: '100%',
    borderRadius: 31,
  },
  circleCommunityTitle: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 14,
  },
  centerBox: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
});
