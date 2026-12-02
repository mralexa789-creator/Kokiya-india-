import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo,
  createContext,
  useContext,
} from 'react';
import { NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import * as FS from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Share,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  StatusBar,
  useWindowDimensions,
} from 'react-native';

// =====================================================================
// विज्ञापन (Google AdMob)
// अभी Google के टेस्ट विज्ञापन लगे हैं। असली कमाई के लिए admob.google.com पर अकाउंट बनाकर
// नीचे AD_UNITS और app.json में androidAppId की असली ID बदलनी होगी।
// Expo Go / Snack में यह लाइब्रेरी नहीं चलती, तब विज्ञापन अपने आप छिपे रहते हैं।
// =====================================================================
let Ads = null;
try {
  Ads = require('react-native-google-mobile-ads');
} catch (e) {
  // Expo Go में उपलब्ध नहीं
}

const AD_UNITS = {
  banner: Ads ? Ads.TestIds.BANNER : '',
  interstitial: Ads ? Ads.TestIds.INTERSTITIAL : '',
};

let interstitial = null;
let interstitialLoaded = false;
let lastInterstitialAt = 0;

const loadInterstitial = () => {
  if (!Ads) return;
  try {
    interstitial = Ads.InterstitialAd.createForAdRequest(AD_UNITS.interstitial, {
      requestNonPersonalizedAdsOnly: true,
    });
    interstitialLoaded = false;
    interstitial.addAdEventListener(Ads.AdEventType.LOADED, () => {
      interstitialLoaded = true;
    });
    interstitial.addAdEventListener(Ads.AdEventType.CLOSED, () => {
      loadInterstitial();
    });
    interstitial.addAdEventListener(Ads.AdEventType.ERROR, () => {
      interstitialLoaded = false;
    });
    interstitial.load();
  } catch (e) {
    console.warn('Interstitial load failed:', e);
  }
};

// पूरी स्क्रीन का विज्ञापन: ज़्यादा परेशान न करे, इसलिए 3 मिनट में सिर्फ़ एक बार
const showInterstitial = () => {
  if (!Ads || !interstitial || !interstitialLoaded) return;
  if (Date.now() - lastInterstitialAt < 180000) return;
  try {
    lastInterstitialAt = Date.now();
    interstitial.show();
  } catch (e) {
    console.warn('Interstitial show failed:', e);
  }
};

const AdBanner = memo(() => {
  const [failed, setFailed] = useState(false);
  if (!Ads || failed) return null;
  const { BannerAd, BannerAdSize } = Ads;
  return (
    <View style={styles.adWrap}>
      <Text style={styles.adLabel}>विज्ञापन</Text>
      <BannerAd
        unitId={AD_UNITS.banner}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
});

// =====================================================================
// ज़रूरी install:
//   npx expo install @react-navigation/native @react-navigation/bottom-tabs \
//     @react-navigation/native-stack react-native-screens react-native-safe-area-context \
//     expo-video expo-image-picker expo-file-system \
//     @react-native-async-storage/async-storage @expo/vector-icons
// =====================================================================

// --- शुरूआती डिफॉल्ट डेटा ---
const INITIAL_POSTS = [
  {
    id: 'p1',
    user: '@anil_creator',
    avatar: 'https://i.pravatar.cc/100?img=12',
    image: 'https://picsum.photos/seed/anil/800/800',
    likes: 1200,
    caption: 'Designing my new social media app! 🚀',
    commentsList: [
      { id: 'c1', user: '@alok', text: 'Looking amazing bro! 🔥' },
      { id: 'c2', user: '@rahul', text: 'Awesome UI design 👏' },
    ],
  },
  {
    id: 'p2',
    user: '@alok',
    avatar: 'https://i.pravatar.cc/100?img=33',
    image: 'https://picsum.photos/seed/alok/800/800',
    likes: 860,
    caption: 'Sunday vibes ☀️',
    commentsList: [{ id: 'c3', user: '@puchchi_patra', text: 'Enjoy the sun! ☀️' }],
  },
];

const INITIAL_REELS = [
  {
    id: 'r1',
    user: '@anil_creator',
    likes: 5400,
    caption: 'Behind the scenes of my app 🎬',
    bg: '#1f2a44',
    video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    commentsList: [{ id: 'rc1', user: '@alok', text: 'Super cool workflow!' }],
  },
  {
    id: 'r2',
    user: '@alok',
    likes: 3200,
    caption: 'Quick workout routine 💪',
    bg: '#44201f',
    video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    commentsList: [],
  },
];

const SEARCH_USERS = [
  { id: '1', name: 'Alok', username: '@alok', avatar: 'https://i.pravatar.cc/100?img=33' },
  { id: '2', name: 'Rahul', username: '@rahul', avatar: 'https://i.pravatar.cc/100?img=15' },
  { id: '3', name: 'Puchchi Patra', username: '@puchchi_patra', avatar: 'https://i.pravatar.cc/100?img=47' },
];

// चैट की key यूजरनेम होती है (जैसे '@alok')
const DEFAULT_CHATS = {
  '@puchchi_patra': {
    user: 'Puchchi Patra',
    avatar: 'https://i.pravatar.cc/100?img=47',
    messages: [{ id: 'm1', sender: 'them', text: 'Hello! Welcome to Kokiya India!' }],
  },
};

const SESSION_KEY = '@active_user_session';
const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
const normalizeUsername = (raw) => raw.trim().replace(/^@+/, '').toLowerCase();

const storageKeys = (username) => ({
  posts: `@posts_${username}`,
  reels: `@reels_${username}`,
  likes: `@likes_${username}`,
  chats: `@chats_${username}`,
});

const formatCount = (n) => {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
};

// --- मीडिया फ़ाइलें: picker की फ़ाइल cache में होती है और सिस्टम उसे मिटा सकता है,
//     इसलिए अपलोड पर उसे ऐप की स्थायी फ़ोल्डर में कॉपी करते हैं ---
const getDocBase = () => {
  const base = (FS.Paths && FS.Paths.document && FS.Paths.document.uri) || FS.documentDirectory;
  if (!base) return null;
  return base.endsWith('/') ? base : `${base}/`;
};

// 'media/नाम.jpg' जैसे सेव किए रास्ते को असली पूरा रास्ता बनाता है
const resolveMedia = (uri) => {
  if (uri && uri.startsWith('media/')) {
    const base = getDocBase();
    return base ? base + uri : uri;
  }
  return uri;
};

const persistMedia = async (uri, type) => {
  try {
    const rawExt = uri.split('?')[0].split('.').pop() || '';
    const ext = /^[a-z0-9]{2,5}$/i.test(rawExt) ? rawExt.toLowerCase() : type === 'reel' ? 'mp4' : 'jpg';
    const name = `${type}_${Date.now()}.${ext}`;

    if (FS.File && FS.Directory && FS.Paths) {
      // नया FileSystem API (SDK 54+)
      const dir = new FS.Directory(FS.Paths.document, 'media');
      try {
        dir.create({ intermediates: true, idempotent: true });
      } catch (e) {
        // फ़ोल्डर पहले से हो सकता है
      }
      new FS.File(uri).copy(new FS.File(dir, name));
      return `media/${name}`;
    }

    if (FS.copyAsync && FS.documentDirectory) {
      // पुराना FileSystem API
      const dirUri = `${FS.documentDirectory}media/`;
      try {
        await FS.makeDirectoryAsync(dirUri, { intermediates: true });
      } catch (e) {
        // फ़ोल्डर पहले से हो सकता है
      }
      await FS.copyAsync({ from: uri, to: dirUri + name });
      return `media/${name}`;
    }
  } catch (e) {
    console.warn('Media copy failed, using original file:', e);
  }
  return uri;
};

// --- ग्लोबल स्टेट (हर यूजर का डेटा अलग-अलग सेव होता है) ---
const AppContext = createContext(null);

const AppProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [posts, setPosts] = useState(INITIAL_POSTS);
  const [reels, setReels] = useState(INITIAL_REELS);
  const [likedIds, setLikedIds] = useState({});
  const [chats, setChats] = useState(DEFAULT_CHATS);
  const [loading, setLoading] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [commentsTarget, setCommentsTarget] = useState(null); // { type, id } या null

  const userRef = useRef(null);
  userRef.current = currentUser;
  const idCounter = useRef(0);
  const makeId = (prefix) => {
    idCounter.current += 1;
    return `${prefix}_${Date.now()}_${idCounter.current}`;
  };

  const resetToDefaults = () => {
    setPosts(INITIAL_POSTS);
    setReels(INITIAL_REELS);
    setLikedIds({});
    setChats(DEFAULT_CHATS);
  };

  const loadUserData = async (username) => {
    try {
      const k = storageKeys(username);
      const pairs = await AsyncStorage.multiGet([k.posts, k.reels, k.likes, k.chats]);
      const saved = Object.fromEntries(pairs);
      const parse = (text, fallback) => {
        if (!text) return fallback;
        try {
          return JSON.parse(text);
        } catch (e) {
          console.warn('Corrupt saved data ignored:', e);
          return fallback;
        }
      };

      setPosts(parse(saved[k.posts], INITIAL_POSTS));
      setReels(parse(saved[k.reels], INITIAL_REELS));
      setLikedIds(parse(saved[k.likes], {}));

      const loadedChats = parse(saved[k.chats], DEFAULT_CHATS);
      // पुराने वर्शन में चैट की key '1' थी, उसे यूजरनेम वाली key में बदलो
      if (loadedChats['1'] && !loadedChats['@puchchi_patra']) {
        loadedChats['@puchchi_patra'] = loadedChats['1'];
      }
      delete loadedChats['1'];
      setChats(loadedChats);
    } catch (e) {
      console.warn('User data load error:', e);
      resetToDefaults();
    }
  };

  // ऐप खुलने पर पिछला लॉगिन सेशन देखो
  useEffect(() => {
    (async () => {
      try {
        const savedUser = await AsyncStorage.getItem(SESSION_KEY);
        if (savedUser) {
          const userObj = JSON.parse(savedUser);
          await loadUserData(userObj.username);
          setCurrentUser(userObj);
          setHydrated(true);
        }
      } catch (e) {
        console.warn('Session load error:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // डेटा बदलते ही अपने आप सेव
  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const k = storageKeys(currentUser.username);
    AsyncStorage.multiSet([
      [k.posts, JSON.stringify(posts)],
      [k.reels, JSON.stringify(reels)],
      [k.likes, JSON.stringify(likedIds)],
      [k.chats, JSON.stringify(chats)],
    ]).catch((e) => console.warn('Save failed:', e));
  }, [hydrated, currentUser, posts, reels, likedIds, chats]);

  const login = useCallback(async (rawUsername) => {
    const name = normalizeUsername(rawUsername);
    if (!USERNAME_RE.test(name)) {
      return {
        ok: false,
        error: 'यूजरनेम 3 से 20 अक्षर का हो, और उसमें सिर्फ़ अंग्रेज़ी अक्षर, अंक, _ या . हो (खाली जगह नहीं)।',
      };
    }
    const userObj = { username: `@${name}`, avatar: 'https://i.pravatar.cc/100?img=12' };
    await loadUserData(userObj.username);
    try {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(userObj));
    } catch (e) {
      console.warn('Session save failed:', e);
    }
    setCurrentUser(userObj);
    setHydrated(true);
    return { ok: true };
  }, []);

  const logout = useCallback(async () => {
    setHydrated(false);
    setCommentsTarget(null);
    setCurrentUser(null);
    resetToDefaults();
    try {
      await AsyncStorage.removeItem(SESSION_KEY);
    } catch (e) {
      console.warn('Logout cleanup failed:', e);
    }
  }, []);

  const toggleLike = useCallback((key) => {
    setLikedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const openComments = useCallback((type, id) => setCommentsTarget({ type, id }), []);
  const closeComments = useCallback(() => setCommentsTarget(null), []);

  const addComment = useCallback((type, id, text) => {
    const user = userRef.current;
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    const comment = { id: makeId('cm'), user: user.username, text: trimmed };
    const add = (item) =>
      item.id === id ? { ...item, commentsList: [comment, ...item.commentsList] } : item; // नया सबसे ऊपर
    if (type === 'post') setPosts((prev) => prev.map(add));
    else if (type === 'reel') setReels((prev) => prev.map(add));
  }, []);

  const createPost = useCallback((type, mediaUri, caption) => {
    const user = userRef.current;
    if (!user) return;
    if (type === 'post') {
      const newPost = {
        id: makeId('p'),
        user: user.username,
        avatar: user.avatar,
        image: mediaUri,
        likes: 0,
        caption,
        commentsList: [],
      };
      setPosts((prev) => [newPost, ...prev]);
    } else {
      const newReel = {
        id: makeId('r'),
        user: user.username,
        likes: 0,
        caption,
        bg: '#000',
        video: mediaUri,
        commentsList: [],
      };
      setReels((prev) => [newReel, ...prev]);
    }
  }, []);

  // चैट मौजूद न हो तो बनाता है, और उसकी key लौटाता है
  const ensureChat = useCallback((person) => {
    setChats((prev) =>
      prev[person.username]
        ? prev
        : { ...prev, [person.username]: { user: person.name, avatar: person.avatar, messages: [] } }
    );
    return person.username;
  }, []);

  const sendMessage = useCallback((chatId, text) => {
    const trimmed = text.trim();
    if (!trimmed || !userRef.current) return;
    const message = { id: makeId('m'), sender: 'me', text: trimmed };
    setChats((prev) => {
      const chat = prev[chatId];
      if (!chat) return prev;
      return { ...prev, [chatId]: { ...chat, messages: [...chat.messages, message] } };
    });
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      loading,
      posts,
      reels,
      likedIds,
      chats,
      commentsTarget,
      login,
      logout,
      toggleLike,
      openComments,
      closeComments,
      addComment,
      createPost,
      ensureChat,
      sendMessage,
    }),
    [
      currentUser, loading, posts, reels, likedIds, chats, commentsTarget,
      login, logout, toggleLike, openComments, closeComments, addComment,
      createPost, ensureChat, sendMessage,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

const useApp = () => useContext(AppContext);

// --- लॉगिन स्क्रीन ---
const AuthScreen = () => {
  const [inputUsername, setInputUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const { login } = useApp();

  const handleLogin = async () => {
    if (busy) return;
    setBusy(true);
    const result = await login(inputUsername);
    setBusy(false);
    if (!result.ok) Alert.alert('ध्यान दें', result.error);
  };

  return (
    <SafeAreaView style={styles.authContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.authInner}
      >
        <Image source={require('./assets/icon.png')} style={styles.authLogo} />
        <Text style={styles.authTitle}>Kokiya India</Text>
        <Text style={styles.authSubtitle}>
          अपना यूजरनेम डालकर अपनी प्रोफाइल खोलें। आपका डेटा इसी फ़ोन में सेव रहता है।
        </Text>

        <TextInput
          style={styles.authInput}
          placeholder="यूजरनेम दर्ज करें (उदा: my_account)"
          placeholderTextColor="#888"
          value={inputUsername}
          onChangeText={setInputUsername}
          onSubmitEditing={handleLogin}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="यूजरनेम"
        />
        <TouchableOpacity
          style={[styles.authBtn, busy && styles.btnDisabled]}
          onPress={handleLogin}
          disabled={busy}
          accessibilityRole="button"
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.authBtnText}>लॉगिन करें</Text>}
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// --- कमेंट्स शीट (एक ही, पूरे ऐप के ऊपर; Feed और Reels दोनों इसे खोलते हैं) ---
const CommentsModal = () => {
  const { posts, reels, commentsTarget, closeComments, addComment } = useApp();
  const [commentText, setCommentText] = useState('');
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const visible = commentsTarget !== null;

  useEffect(() => {
    if (!visible) setCommentText('');
  }, [visible]);

  const comments = useMemo(() => {
    if (!commentsTarget) return [];
    const list = commentsTarget.type === 'post' ? posts : reels;
    const item = list.find((x) => x.id === commentsTarget.id);
    return item ? item.commentsList : [];
  }, [commentsTarget, posts, reels]);

  const canSend = commentText.trim().length > 0;

  const handleSend = () => {
    if (!canSend || !commentsTarget) return;
    addComment(commentsTarget.type, commentsTarget.id, commentText);
    setCommentText('');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={closeComments}>
      <View style={styles.modalOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={closeComments}
          accessibilityLabel="कमेंट बंद करें"
        />
        <KeyboardAvoidingView behavior="padding">
          <View
            style={[
              styles.modalContent,
              { height: windowHeight * 0.6, paddingBottom: insets.bottom || 12 },
            ]}
          >
            <View style={styles.modalHandleBar} />
            <Text style={styles.modalTitle}>कमेंट्स</Text>

            <FlatList
              data={comments}
              keyExtractor={(item) => item.id}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.commentsListContainer}
              ListEmptyComponent={
                <Text style={styles.emptyText}>कोई कमेंट नहीं है। पहला कमेंट करें!</Text>
              }
              renderItem={({ item }) => (
                <View style={styles.commentItem}>
                  <Text style={styles.commentUser}>{item.user}</Text>
                  <Text style={styles.commentText}>{item.text}</Text>
                </View>
              )}
            />

            <View style={styles.commentInputRow}>
              <TextInput
                style={styles.commentInput}
                placeholder="कमेंट लिखें..."
                placeholderTextColor="#888"
                value={commentText}
                onChangeText={setCommentText}
                onSubmitEditing={handleSend}
                returnKeyType="send"
                accessibilityLabel="कमेंट लिखें"
              />
              <TouchableOpacity
                style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                onPress={handleSend}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel="कमेंट भेजें"
              >
                <Ionicons name="send" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

// --- होम फीड ---
const PostCard = memo(({ post, isLiked, onToggleLike, onOpenComments }) => {
  const likeCount = post.likes + (isLiked ? 1 : 0);

  const onShare = useCallback(async () => {
    try {
      await Share.share({ message: `${post.user}: ${post.caption}` });
    } catch (e) {
      console.warn('Share failed:', e);
    }
  }, [post.user, post.caption]);

  return (
    <View style={styles.postCard}>
      <View style={styles.postHeader}>
        <Image source={{ uri: post.avatar }} style={styles.avatarMini} />
        <Text style={styles.username}>{post.user}</Text>
      </View>

      <Image source={{ uri: resolveMedia(post.image) }} style={styles.postImage} resizeMode="cover" />

      <View style={styles.postActions}>
        <TouchableOpacity
          style={styles.actionRow}
          onPress={() => onToggleLike(`post-${post.id}`)}
          accessibilityRole="button"
          accessibilityLabel={isLiked ? 'अनलाइक करें' : 'लाइक करें'}
        >
          <Ionicons
            name={isLiked ? 'heart' : 'heart-outline'}
            size={24}
            color={isLiked ? '#ed4956' : '#333'}
          />
          <Text style={styles.actionBtn}>{formatCount(likeCount)}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionRow}
          onPress={() => onOpenComments('post', post.id)}
          accessibilityRole="button"
          accessibilityLabel="कमेंट खोलें"
        >
          <Ionicons name="chatbubble-outline" size={22} color="#333" />
          <Text style={styles.actionBtn}>{formatCount(post.commentsList.length)}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionRow}
          onPress={onShare}
          accessibilityRole="button"
          accessibilityLabel="शेयर करें"
        >
          <Ionicons name="paper-plane-outline" size={22} color="#333" />
        </TouchableOpacity>
      </View>

      <Text style={styles.caption}>
        <Text style={styles.username}>{post.user} </Text>
        {post.caption}
      </Text>
    </View>
  );
});

const FeedScreen = () => {
  const { posts, likedIds, toggleLike, openComments } = useApp();

  // हर 3 पोस्ट के बाद एक विज्ञापन (अगर विज्ञापन उपलब्ध हों)
  const feedData = useMemo(() => {
    if (!Ads) return posts;
    const out = [];
    posts.forEach((p, i) => {
      out.push(p);
      if ((i + 1) % 3 === 0) out.push({ id: `ad_${i}`, isAd: true });
    });
    return out;
  }, [posts]);

  const renderItem = useCallback(
    ({ item }) =>
      item.isAd ? (
        <AdBanner />
      ) : (
        <PostCard
          post={item}
          isLiked={!!likedIds[`post-${item.id}`]}
          onToggleLike={toggleLike}
          onOpenComments={openComments}
        />
      ),
    [likedIds, toggleLike, openComments]
  );

  return (
    <FlatList
      style={styles.container}
      data={feedData}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      extraData={likedIds}
      showsVerticalScrollIndicator={false}
    />
  );
};

// --- रील्स ---
const ReelItem = memo(
  ({ reel, height, isActive, suspended, muted, isLiked, onToggleLike, onOpenComments, onToggleMute }) => {
    const [userPaused, setUserPaused] = useState(false);
    const { width } = useWindowDimensions();

    const player = useVideoPlayer(resolveMedia(reel.video), (p) => {
      p.loop = true;
      p.muted = muted;
    });

    useEffect(() => {
      player.muted = muted;
    }, [player, muted]);

    // सिर्फ़ तभी चले जब रील दिख रही हो, स्क्रीन फ़ोकस में हो और यूजर ने रोका न हो
    const shouldPlay = isActive && !suspended && !userPaused;
    useEffect(() => {
      try {
        if (shouldPlay) player.play();
        else player.pause();
      } catch (e) {
        // प्लेयर हट चुका हो सकता है
      }
    }, [player, shouldPlay]);

    // दूसरी रील पर जाने पर "रोका हुआ" वाली हालत रीसेट
    useEffect(() => {
      if (!isActive) setUserPaused(false);
    }, [isActive]);

    const likeCount = reel.likes + (isLiked ? 1 : 0);

    const onShare = async () => {
      try {
        await Share.share({ message: `${reel.user}: ${reel.caption}` });
      } catch (e) {
        console.warn('Share failed:', e);
      }
    };

    return (
      <View style={[styles.reelContainer, { height, width, backgroundColor: reel.bg }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setUserPaused((p) => !p)}>
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
          />
          {userPaused && isActive && (
            <View style={styles.pauseOverlay} pointerEvents="none">
              <Ionicons name="play" size={64} color="rgba(255,255,255,0.85)" />
            </View>
          )}
        </Pressable>

        <View style={styles.reelSide}>
          <TouchableOpacity
            style={styles.reelAction}
            onPress={() => onToggleLike(`reel-${reel.id}`)}
            accessibilityRole="button"
            accessibilityLabel={isLiked ? 'अनलाइक करें' : 'लाइक करें'}
          >
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={32}
              color={isLiked ? '#ed4956' : '#fff'}
            />
            <Text style={styles.reelActionText}>{formatCount(likeCount)}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.reelAction}
            onPress={() => onOpenComments('reel', reel.id)}
            accessibilityRole="button"
            accessibilityLabel="कमेंट खोलें"
          >
            <Ionicons name="chatbubble-outline" size={30} color="#fff" />
            <Text style={styles.reelActionText}>{formatCount(reel.commentsList.length)}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.reelAction}
            onPress={onShare}
            accessibilityRole="button"
            accessibilityLabel="शेयर करें"
          >
            <Ionicons name="paper-plane-outline" size={28} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.reelAction}
            onPress={onToggleMute}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'आवाज़ चालू करें' : 'आवाज़ बंद करें'}
          >
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.reelInfo} pointerEvents="none">
          <Text style={styles.reelUser}>{reel.user}</Text>
          <Text style={styles.reelCaption} numberOfLines={3}>
            {reel.caption}
          </Text>
        </View>
      </View>
    );
  }
);

const ReelsScreen = () => {
  const { reels, likedIds, toggleLike, openComments, commentsTarget } = useApp();
  const isFocused = useIsFocused();
  const [areaHeight, setAreaHeight] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0 && viewableItems[0].index != null) {
      setActiveIndex(viewableItems[0].index);
    }
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 80 }).current;

  const toggleMute = useCallback(() => setMuted((m) => !m), []);
  const suspended = !isFocused || commentsTarget !== null;

  const renderItem = useCallback(
    ({ item, index }) => (
      <ReelItem
        reel={item}
        height={areaHeight}
        isActive={index === activeIndex}
        suspended={suspended}
        muted={muted}
        isLiked={!!likedIds[`reel-${item.id}`]}
        onToggleLike={toggleLike}
        onOpenComments={openComments}
        onToggleMute={toggleMute}
      />
    ),
    [areaHeight, activeIndex, suspended, muted, likedIds, toggleLike, openComments, toggleMute]
  );

  return (
    <View style={styles.reelsArea} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
      {areaHeight > 0 && (
        <FlatList
          data={reels}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          extraData={[activeIndex, suspended, muted, likedIds, areaHeight]}
          pagingEnabled
          snapToInterval={areaHeight}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: areaHeight, offset: areaHeight * index, index })}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          removeClippedSubviews
          ListEmptyComponent={<Text style={styles.emptyText}>अभी कोई रील नहीं है।</Text>}
        />
      )}
    </View>
  );
};

// --- सर्च ---
const SearchScreen = ({ navigation }) => {
  const { ensureChat } = useApp();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return SEARCH_USERS;
    return SEARCH_USERS.filter(
      (u) => u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  }, [query]);

  const openChat = (person) => {
    const chatId = ensureChat(person);
    navigation.navigate('Chat', { chatId });
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchBarWrap}>
        <Ionicons name="search" size={18} color="#888" />
        <TextInput
          style={styles.searchInput}
          placeholder="यूजर खोजें..."
          placeholderTextColor="#888"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="यूजर खोजें"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="खोज साफ़ करें">
            <Ionicons name="close-circle" size={18} color="#aaa" />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.emptyText}>कोई यूजर नहीं मिला।</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.userRow} onPress={() => openChat(item)} accessibilityRole="button">
            <Image source={{ uri: item.avatar }} style={styles.avatarMedium} />
            <View style={{ flex: 1 }}>
              <Text style={styles.userRowName}>{item.name}</Text>
              <Text style={styles.userRowSub}>{item.username}</Text>
            </View>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color="#007AFF" />
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

// --- बनाएँ (पोस्ट / रील अपलोड) ---
const CreateScreen = ({ navigation }) => {
  const { createPost } = useApp();
  const [type, setType] = useState('post');
  const [media, setMedia] = useState(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);

  const pickMedia = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('इजाज़त चाहिए', 'फ़ोटो/वीडियो चुनने के लिए गैलरी की इजाज़त दें।');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: type === 'post' ? ['images'] : ['videos'],
        quality: 0.8,
        allowsEditing: type === 'post',
        aspect: type === 'post' ? [1, 1] : undefined,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setMedia(result.assets[0].uri);
      }
    } catch (e) {
      console.warn('Pick failed:', e);
      Alert.alert('दिक्कत', 'फ़ाइल चुनी नहीं जा सकी। दोबारा कोशिश करें।');
    }
  };

  const switchType = (t) => {
    if (t === type) return;
    setType(t);
    setMedia(null);
  };

  const handlePublish = async () => {
    if (!media || busy) return;
    setBusy(true);
    try {
      const saved = await persistMedia(media, type);
      createPost(type, saved, caption.trim());
      setMedia(null);
      setCaption('');
      navigation.navigate(type === 'post' ? 'Home' : 'Reels');
      showInterstitial();
    } catch (e) {
      console.warn('Publish failed:', e);
      Alert.alert('दिक्कत', 'अपलोड नहीं हो सका।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <FlatList
        data={[]}
        renderItem={null}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.createWrap}>
            <View style={styles.segment}>
              {[
                ['post', 'पोस्ट'],
                ['reel', 'रील'],
              ].map(([key, label]) => (
                <TouchableOpacity
                  key={key}
                  style={[styles.segmentBtn, type === key && styles.segmentBtnActive]}
                  onPress={() => switchType(key)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.segmentText, type === key && styles.segmentTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={styles.pickBox} onPress={pickMedia} accessibilityRole="button">
              {media && type === 'post' ? (
                <Image source={{ uri: media }} style={styles.pickPreview} resizeMode="cover" />
              ) : media && type === 'reel' ? (
                <View style={styles.pickEmpty}>
                  <Ionicons name="checkmark-circle" size={48} color="#2ecc71" />
                  <Text style={styles.pickText}>वीडियो चुन लिया गया (बदलने के लिए दबाएँ)</Text>
                </View>
              ) : (
                <View style={styles.pickEmpty}>
                  <Ionicons name={type === 'post' ? 'image-outline' : 'videocam-outline'} size={48} color="#888" />
                  <Text style={styles.pickText}>
                    {type === 'post' ? 'फ़ोटो चुनें' : 'वीडियो चुनें'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TextInput
              style={styles.captionInput}
              placeholder="कैप्शन लिखें..."
              placeholderTextColor="#888"
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={300}
              accessibilityLabel="कैप्शन"
            />

            <TouchableOpacity
              style={[styles.authBtn, (!media || busy) && styles.btnDisabled]}
              onPress={handlePublish}
              disabled={!media || busy}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.authBtnText}>{type === 'post' ? 'पोस्ट करें' : 'रील पोस्ट करें'}</Text>
              )}
            </TouchableOpacity>
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
};

// --- मैसेज लिस्ट ---
const MessagesScreen = ({ navigation }) => {
  const { chats } = useApp();
  const list = useMemo(
    () =>
      Object.entries(chats).map(([id, chat]) => {
        const last = chat.messages[chat.messages.length - 1];
        return { id, ...chat, last };
      }),
    [chats]
  );

  return (
    <FlatList
      style={styles.container}
      data={list}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <Text style={styles.emptyText}>अभी कोई चैट नहीं है। सर्च से किसी को ढूँढकर मैसेज करें।</Text>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.userRow}
          onPress={() => navigation.navigate('Chat', { chatId: item.id })}
          accessibilityRole="button"
        >
          <Image source={{ uri: item.avatar }} style={styles.avatarMedium} />
          <View style={{ flex: 1 }}>
            <Text style={styles.userRowName}>{item.user}</Text>
            <Text style={styles.userRowSub} numberOfLines={1}>
              {item.last ? (item.last.sender === 'me' ? 'आप: ' : '') + item.last.text : 'चैट शुरू करें'}
            </Text>
          </View>
        </TouchableOpacity>
      )}
    />
  );
};

// --- चैट स्क्रीन ---
const ChatScreen = ({ route, navigation }) => {
  const { chatId } = route.params;
  const { chats, sendMessage } = useApp();
  const chat = chats[chatId];
  const [text, setText] = useState('');
  const listRef = useRef(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (chat) navigation.setOptions({ title: chat.user });
  }, [chat, navigation]);

  const messages = chat ? chat.messages : [];

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    }
  }, [messages.length]);

  const canSend = text.trim().length > 0;
  const handleSend = () => {
    if (!canSend) return;
    sendMessage(chatId, text);
    setText('');
  };

  if (!chat) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <Text style={styles.emptyText}>यह चैट नहीं मिली।</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 12 }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.emptyText}>पहला मैसेज भेजें 👋</Text>}
        renderItem={({ item }) => {
          const mine = item.sender === 'me';
          return (
            <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
              <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                <Text style={mine ? styles.bubbleTextMine : styles.bubbleTextTheirs}>{item.text}</Text>
              </View>
            </View>
          );
        }}
      />
      <View style={[styles.commentInputRow, { paddingBottom: insets.bottom || 12, paddingHorizontal: 12 }]}>
        <TextInput
          style={styles.commentInput}
          placeholder="मैसेज लिखें..."
          placeholderTextColor="#888"
          value={text}
          onChangeText={setText}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          accessibilityLabel="मैसेज लिखें"
        />
        <TouchableOpacity
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="मैसेज भेजें"
        >
          <Ionicons name="send" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

// --- प्रोफ़ाइल ---
const ProfileScreen = () => {
  const { currentUser, posts, reels, logout } = useApp();
  const { width } = useWindowDimensions();
  const tile = (width - 4) / 3;

  const mine = useMemo(
    () => posts.filter((p) => currentUser && p.user === currentUser.username),
    [posts, currentUser]
  );
  const myReels = useMemo(
    () => reels.filter((r) => currentUser && r.user === currentUser.username),
    [reels, currentUser]
  );

  const confirmLogout = () => {
    Alert.alert('लॉगआउट', 'क्या आप लॉगआउट करना चाहते हैं? आपका डेटा फ़ोन में सेव रहेगा।', [
      { text: 'रद्द करें', style: 'cancel' },
      { text: 'लॉगआउट', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <FlatList
      style={styles.container}
      data={mine}
      keyExtractor={(item) => item.id}
      numColumns={3}
      columnWrapperStyle={{ gap: 2 }}
      ItemSeparatorComponent={() => <View style={{ height: 2 }} />}
      ListHeaderComponent={
        <View style={styles.profileHeader}>
          <Image source={{ uri: currentUser?.avatar }} style={styles.avatarLarge} />
          <Text style={styles.profileName}>{currentUser?.username}</Text>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statNum}>{mine.length}</Text>
              <Text style={styles.statLabel}>पोस्ट</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNum}>{myReels.length}</Text>
              <Text style={styles.statLabel}>रील्स</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} accessibilityRole="button">
            <Text style={styles.logoutText}>लॉगआउट</Text>
          </TouchableOpacity>
        </View>
      }
      ListEmptyComponent={<Text style={styles.emptyText}>अभी कोई पोस्ट नहीं। "बनाएँ" टैब से शुरू करें!</Text>}
      renderItem={({ item }) => (
        <Image
          source={{ uri: resolveMedia(item.image) }}
          style={{ width: tile, height: tile, backgroundColor: '#eee' }}
        />
      )}
    />
  );
};

// --- नेविगेशन ---
const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const TAB_ICONS = {
  Home: ['home', 'home-outline'],
  Search: ['search', 'search-outline'],
  Create: ['add-circle', 'add-circle-outline'],
  Reels: ['film', 'film-outline'],
  Profile: ['person', 'person-outline'],
};

const Tabs = () => (
  <Tab.Navigator
    screenOptions={({ route, navigation }) => ({
      tabBarActiveTintColor: '#007AFF',
      tabBarInactiveTintColor: '#777',
      tabBarIcon: ({ focused, color, size }) => {
        const [on, off] = TAB_ICONS[route.name];
        return <Ionicons name={focused ? on : off} size={size} color={color} />;
      },
      headerRight:
        route.name === 'Home'
          ? () => (
              <TouchableOpacity
                style={{ marginRight: 16 }}
                onPress={() => navigation.getParent()?.navigate('Messages')}
                accessibilityRole="button"
                accessibilityLabel="मैसेज खोलें"
              >
                <Ionicons name="paper-plane-outline" size={24} color="#222" />
              </TouchableOpacity>
            )
          : undefined,
    })}
  >
    <Tab.Screen name="Home" component={FeedScreen} options={{ title: 'Kokiya India', tabBarLabel: 'होम' }} />
    <Tab.Screen name="Search" component={SearchScreen} options={{ title: 'खोजें', tabBarLabel: 'खोजें' }} />
    <Tab.Screen name="Create" component={CreateScreen} options={{ title: 'नया बनाएँ', tabBarLabel: 'बनाएँ' }} />
    <Tab.Screen
      name="Reels"
      component={ReelsScreen}
      options={{ headerShown: false, tabBarLabel: 'रील्स' }}
    />
    <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'प्रोफ़ाइल', tabBarLabel: 'प्रोफ़ाइल' }} />
  </Tab.Navigator>
);

const RootNavigator = () => {
  const { currentUser, loading } = useApp();

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!currentUser) return <AuthScreen />;

  return (
    <>
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Messages" component={MessagesScreen} options={{ title: 'मैसेज' }} />
          <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'चैट' }} />
        </Stack.Navigator>
      </NavigationContainer>
      <CommentsModal />
    </>
  );
};

export default function App() {
  useEffect(() => {
    if (!Ads) return;
    Ads.default()
      .initialize()
      .then(loadInterstitial)
      .catch((e) => console.warn('Ads init failed:', e));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}

// --- स्टाइल ---
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 32, paddingHorizontal: 24, fontSize: 15 },

  // लॉगिन
  authContainer: { flex: 1, backgroundColor: '#fff' },
  authInner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  authTitle: { fontSize: 34, fontWeight: '800', marginTop: 8, color: '#111' },
  authSubtitle: { fontSize: 14, color: '#666', textAlign: 'center', marginTop: 8, marginBottom: 24, lineHeight: 20 },
  authInput: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fafafa',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111',
    marginBottom: 14,
  },
  authBtn: {
    width: '100%',
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  btnDisabled: { opacity: 0.5 },
  authLogo: { width: 120, height: 120, borderRadius: 28 },

  // विज्ञापन
  adWrap: { alignItems: 'center', paddingVertical: 8, marginBottom: 6, backgroundColor: '#fafafa' },
  adLabel: { fontSize: 11, color: '#999', marginBottom: 4 },

  // कमेंट्स
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  modalHandleBar: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#ccc',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center', marginBottom: 8, color: '#111' },
  commentsListContainer: { paddingBottom: 8 },
  commentItem: { paddingVertical: 8 },
  commentUser: { fontWeight: '700', fontSize: 13, color: '#111' },
  commentText: { fontSize: 14, color: '#333', marginTop: 2 },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ddd',
    backgroundColor: '#fff',
  },
  commentInput: {
    flex: 1,
    backgroundColor: '#f2f2f2',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 15,
    color: '#111',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#a8cffc' },

  // फीड
  postCard: { marginBottom: 14, backgroundColor: '#fff' },
  postHeader: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  avatarMini: { width: 34, height: 34, borderRadius: 17, marginRight: 10, backgroundColor: '#eee' },
  username: { fontWeight: '700', fontSize: 14, color: '#111' },
  postImage: { width: '100%', aspectRatio: 1, backgroundColor: '#eee' },
  postActions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, gap: 18 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtn: { fontSize: 14, fontWeight: '600', color: '#333' },
  caption: { paddingHorizontal: 12, paddingTop: 8, fontSize: 14, color: '#222', lineHeight: 20 },

  // रील्स
  reelsArea: { flex: 1, backgroundColor: '#000' },
  reelContainer: { justifyContent: 'flex-end', overflow: 'hidden' },
  pauseOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  reelSide: { position: 'absolute', right: 12, bottom: 90, alignItems: 'center', gap: 22 },
  reelAction: { alignItems: 'center' },
  reelActionText: { color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 2 },
  reelInfo: { position: 'absolute', left: 14, right: 80, bottom: 28 },
  reelUser: { color: '#fff', fontSize: 16, fontWeight: '800', marginBottom: 4 },
  reelCaption: { color: '#fff', fontSize: 14, lineHeight: 19 },

  // सर्च और यूजर लिस्ट
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f2f2',
    borderRadius: 12,
    margin: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: '#111' },
  userRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, gap: 12 },
  avatarMedium: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#eee' },
  userRowName: { fontSize: 15, fontWeight: '700', color: '#111' },
  userRowSub: { fontSize: 13, color: '#777', marginTop: 2 },

  // बनाएँ
  createWrap: { padding: 16, gap: 14 },
  segment: { flexDirection: 'row', backgroundColor: '#f0f0f0', borderRadius: 12, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: '#fff' },
  segmentText: { fontSize: 15, color: '#777', fontWeight: '600' },
  segmentTextActive: { color: '#007AFF' },
  pickBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#bbb',
    overflow: 'hidden',
    backgroundColor: '#fafafa',
  },
  pickPreview: { width: '100%', height: '100%' },
  pickEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  pickText: { color: '#666', fontSize: 14, textAlign: 'center' },
  captionInput: {
    minHeight: 70,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: '#111',
    textAlignVertical: 'top',
    backgroundColor: '#fafafa',
  },

  // चैट
  bubbleRow: { marginVertical: 3, flexDirection: 'row' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18 },
  bubbleMine: { backgroundColor: '#007AFF', borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: '#eee', borderBottomLeftRadius: 4 },
  bubbleTextMine: { color: '#fff', fontSize: 15 },
  bubbleTextTheirs: { color: '#111', fontSize: 15 },

  // प्रोफ़ाइल
  profileHeader: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 16 },
  avatarLarge: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#eee' },
  profileName: { fontSize: 18, fontWeight: '800', marginTop: 10, color: '#111' },
  statsRow: { flexDirection: 'row', gap: 36, marginTop: 14 },
  stat: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800', color: '#111' },
  statLabel: { fontSize: 13, color: '#777' },
  logoutBtn: {
    marginTop: 16,
    paddingHorizontal: 28,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  logoutText: { color: '#d33', fontWeight: '700' },
});
