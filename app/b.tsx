import { StyleSheet, View, Text, TouchableOpacity, TextInput, SafeAreaView, FlatList, Alert, Platform, Modal, ActivityIndicator } from 'react-native';
import { useState, useCallback } from 'react';
import { useRouter, useFocusEffect } from 'expo-router';
import { getAllWallData, getFavoriteWalls, deleteWallData, saveWallData, type WallData } from '@/utils/storage';
import { createWall, getWallInfo } from '@/utils/api';

type Wall = { id: string; title: string; short_id: string };

export default function BScreen() {
  const router = useRouter();
  const [joinId, setJoinId] = useState('');
  const [activeTab, setActiveTab] = useState('my'); // 'my' or 'favorites'
  const [walls, setWalls] = useState<Wall[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWallTitle, setNewWallTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const joinWall = async () => {
    const trimmed = joinId.trim();
    if (!trimmed) return;
    
    try {
      // Verify wall exists before joining
      await getWallInfo(trimmed);
      router.push(`/wall/${encodeURIComponent(trimmed)}`);
      setJoinId('');
    } catch (error) {
      Alert.alert('오류', '존재하지 않는 담벼락입니다.');
    }
  };

  const showCreateWallModal = () => {
    setShowCreateModal(true);
    setNewWallTitle('');
  };

  const handleCreateWall = async () => {
    if (!newWallTitle.trim()) {
      Alert.alert('오류', '제목을 입력해주세요.');
      return;
    }

    setIsCreating(true);
    try {
      const response = await createWall(newWallTitle.trim());
      
      // Save wall data locally
      const wallData: WallData = {
        short_id: response.data.short_id,
        wall_id: response.data.wall_id,
        title: newWallTitle.trim(),
        created_at: new Date().toISOString(),
      };
      
      await saveWallData(wallData);
      await loadWalls();
      
      setShowCreateModal(false);
      setNewWallTitle('');
      Alert.alert('성공', '담벼락이 생성되었습니다.');
    } catch (error) {
      console.error('Failed to create wall:', error);
      Alert.alert('오류', '담벼락 생성에 실패했습니다.');
    } finally {
      setIsCreating(false);
    }
  };

  const deleteWall = async (shortId: string) => {
    try {
      Alert.alert(
        '담벼락 삭제',
        '정말로 이 담벼락을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
        [
          { text: '취소', style: 'cancel' },
          {
            text: '삭제',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteWallData(shortId);
                await loadWalls();
              } catch (error) {
                console.error('Failed to delete wall:', error);
                Alert.alert('오류', '담벼락을 삭제하는 중 오류가 발생했습니다.');
              }
            },
          },
        ]
      );
    } catch (error) {
      console.error('Error showing delete confirmation:', error);
    }
  };

  const loadWalls = useCallback(async () => {
    try {
      if (activeTab === 'my') {
        const wallData = await getAllWallData();
        const wallList = wallData.map((wall) => ({
          id: wall.short_id,
          title: wall.title,
          short_id: wall.short_id,
        }));
        setWalls(wallList);
      } else {
        // Get favorite walls with their full data
        const favoriteIds = await getFavoriteWalls();
        const allWalls = await getAllWallData();
        
        // Create a map of wall data by short_id for quick lookup
        const wallMap = new Map<string, WallData>();
        allWalls.forEach(wall => {
          wallMap.set(wall.short_id, wall);
        });
        
        // Create wall list with proper titles
        const wallList = favoriteIds.map((id) => {
          const wallData = wallMap.get(id);
          return {
            id,
            title: wallData?.title || id, // Fallback to id if title not found
            short_id: id,
          };
        });
        setWalls(wallList);
      }
    } catch (error) {
      console.error('Failed to load walls:', error);
    }
  }, [activeTab]);

  useFocusEffect(() => {
    loadWalls();
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>담벼락</Text>
          <View style={styles.tabs}>
            <TouchableOpacity onPress={() => setActiveTab('my')}>
              <Text style={[styles.tabText, activeTab === 'my' && styles.activeTabText]}>내 담벼락</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setActiveTab('favorites')}>
              <Text style={[styles.tabText, activeTab === 'favorites' && styles.activeTabText]}>즐겨찾기</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.joinContainer}>
          <TextInput
            style={styles.input}
            placeholder="코드를 입력하세요"
            value={joinId}
            onChangeText={setJoinId}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={joinWall}
          />
          <TouchableOpacity style={styles.joinButton} onPress={joinWall}>
            <Text style={styles.joinButtonText}>+</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.postsContainer}>
          <FlatList
            data={walls}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.postsContentContainer}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {activeTab === 'my' ? '생성된 담벼락이 없습니다.' : '즐겨찾기한 담벼락이 없습니다.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.postItem}
                onPress={() => router.push(`/wall/${item.id}`)}
                onLongPress={() => deleteWall(item.short_id)}
              >
                <Text style={styles.postTitle}>{item.title}</Text>
                <Text style={styles.postSubtitle}>{item.short_id}</Text>
              </TouchableOpacity>
            )}
          />
        </View>

        <TouchableOpacity style={styles.fab} onPress={showCreateWallModal}>
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>

        <Modal
          visible={showCreateModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowCreateModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>새 담벼락 만들기</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="담벼락 제목을 입력하세요"
                value={newWallTitle}
                onChangeText={setNewWallTitle}
                autoFocus={true}
                maxLength={50}
              />
              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => setShowCreateModal(false)}
                >
                  <Text style={styles.cancelButtonText}>취소</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.createButton]}
                  onPress={handleCreateWall}
                  disabled={isCreating}
                >
                  {isCreating ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.createButtonText}>등록하기</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  container: {
    flex: 1,
  },
  header: {
    backgroundColor: '#7eeaff',
    paddingTop: 20,
    paddingBottom: 10,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  headerTitle: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'center',
    marginBottom: 15,
    fontFamily: 'BlackHanSans',
  },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  tabText: {
    fontSize: 18,
    color: '#000',
    opacity: 0.7,
  },
  activeTabText: {
    fontWeight: 'bold',
    opacity: 1,
  },
  joinContainer: {
    flexDirection: 'row',
    margin: 20,
    backgroundColor: '#e0f7fa',
    borderRadius: 12,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 50,
    paddingHorizontal: 20,
    fontSize: 16,
  },
  joinButton: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 5,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  joinButtonText: {
    fontSize: 24,
    color: '#333',
  },
  postsContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  postsContentContainer: {
    paddingBottom: 80, // FAB space
  },
  postItem: {
    backgroundColor: '#7eeaff',
    borderRadius: 25,
    paddingVertical: 15,
    paddingHorizontal: 20,
    marginBottom: 15,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  postTitle: {
    fontSize: 16,
    color: '#000',
    textAlign: 'center',
    fontWeight: 'bold',
  },
  postSubtitle: {
    fontSize: 12,
    color: '#333',
    textAlign: 'center',
    marginTop: 4,
    opacity: 0.8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#888',
  },
  fab: {
    position: 'absolute',
    right: 25,
    bottom: 25,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#7eeaff',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  fabText: {
    fontSize: 30,
    color: '#000',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    width: '80%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#333',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
  },
  createButton: {
    backgroundColor: '#7eeaff',
  },
  cancelButtonText: {
    textAlign: 'center',
    color: '#666',
    fontWeight: 'bold',
  },
  createButtonText: {
    textAlign: 'center',
    color: '#000',
    fontWeight: 'bold',
  },
});
