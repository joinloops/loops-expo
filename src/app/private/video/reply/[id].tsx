import {
    CommentReplyStickerCard,
    STICKER_WIDTH_RATIO,
} from '@/components/feed/CommentReplySticker';
import { PressableHaptics } from '@/components/ui/PressableHaptics';
import {
    commentReplyRouteParams,
    DEFAULT_COMMENT_REPLY_STICKER,
    readCommentReplyParams,
    type CommentReplySticker,
} from '@/types/commentVideoReply';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { requestPermissionsAsync } from 'expo-media-library';
import { Stack, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    AppState,
    Dimensions,
    LayoutChangeEvent,
    Linking,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, {
    cancelAnimation,
    runOnJS,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Camera,
    useCameraDevice,
    useCameraPermission,
    useMicrophonePermission,
} from 'react-native-vision-camera';

const MAX_DURATION = 180;
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const STICKER_WIDTH = SCREEN_WIDTH * STICKER_WIDTH_RATIO;
const MIN_X = SCREEN_WIDTH * 0.08;
const MAX_X = SCREEN_WIDTH * 0.92;
const MIN_Y = SCREEN_HEIGHT * 0.1;
const MAX_Y = SCREEN_HEIGHT * 0.82;

const ReanimatedCamera = Reanimated.createAnimatedComponent(Camera);

const clamp = (value: number, min: number, max: number) => {
    'worklet';
    return Math.min(max, Math.max(min, value));
};

const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export default function CommentVideoReplyCameraScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const camera = useRef<Camera>(null);

    const reply = useMemo(
        () =>
            readCommentReplyParams({
                ...params,
                replyCommentId: params.replyCommentId ?? params.id,
            }),
        [params],
    );

    const [cameraPosition, setCameraPosition] = useState<'front' | 'back'>('front');
    const [flash, setFlash] = useState<'off' | 'on'>('off');
    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [hasRecordedContent, setHasRecordedContent] = useState(false);
    const [recordingDuration, setRecordingDuration] = useState(0);
    const [permissionsDenied, setPermissionsDenied] = useState(false);
    const [hasMovedSticker, setHasMovedSticker] = useState(false);

    const device = useCameraDevice(cameraPosition);
    const { hasPermission, requestPermission } = useCameraPermission();
    const { hasPermission: hasMicPermission, requestPermission: requestMicPermission } =
        useMicrophonePermission();

    const recordingTimer = useRef<ReturnType<typeof setInterval> | null>(null);
    const recordingStartTime = useRef(0);
    const pausedDuration = useRef(0);
    const lastPauseTime = useRef(0);
    const isFinishing = useRef(false);

    const zoom = useSharedValue(1);
    const zoomOffset = useSharedValue(1);
    const zoomIndicatorOpacity = useSharedValue(0);
    const minZoom = device?.minZoom ?? 1;
    const maxZoom = Math.min(device?.maxZoom ?? 1, 20);

    const centerX = useSharedValue(SCREEN_WIDTH * DEFAULT_COMMENT_REPLY_STICKER.x);
    const centerY = useSharedValue(SCREEN_HEIGHT * DEFAULT_COMMENT_REPLY_STICKER.y);
    const stickerScale = useSharedValue(DEFAULT_COMMENT_REPLY_STICKER.scale);
    const stickerHeight = useSharedValue(0);
    const panStartX = useSharedValue(0);
    const panStartY = useSharedValue(0);
    const pinchStartScale = useSharedValue(1);

    const clampZoom = useCallback(
        (value: number) => {
            'worklet';
            return Math.max(minZoom, Math.min(value, maxZoom));
        },
        [minZoom, maxZoom],
    );

    const animatedCameraProps = useAnimatedProps(
        () => ({
            zoom: clampZoom(zoom.value),
        }),
        [zoom],
    );

    const zoomIndicatorStyle = useAnimatedStyle(() => ({
        opacity: zoomIndicatorOpacity.value,
    }));

    const stickerStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: centerX.value - STICKER_WIDTH / 2 },
            { translateY: centerY.value - stickerHeight.value / 2 },
            { scale: stickerScale.value },
        ],
    }));

    const requestPermissions = useCallback(async () => {
        const cameraGranted = hasPermission || (await requestPermission());
        const micGranted = hasMicPermission || (await requestMicPermission());

        setPermissionsDenied(!cameraGranted || !micGranted);
    }, [hasPermission, hasMicPermission, requestPermission, requestMicPermission]);

    useEffect(() => {
        requestPermissions();
    }, []);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active' && (!hasPermission || !hasMicPermission)) {
                requestPermissions();
            }
        });

        return () => subscription.remove();
    }, [hasPermission, hasMicPermission, requestPermissions]);

    useEffect(() => {
        return () => {
            if (recordingTimer.current) {
                clearInterval(recordingTimer.current);
                recordingTimer.current = null;
            }
        };
    }, []);

    const currentSticker = useCallback((): CommentReplySticker => {
        return {
            x: Number((centerX.value / SCREEN_WIDTH).toFixed(4)),
            y: Number((centerY.value / SCREEN_HEIGHT).toFixed(4)),
            scale: Number(stickerScale.value.toFixed(3)),
        };
    }, [centerX, centerY, stickerScale]);

    const goToPreview = useCallback(
        (videoPath: string, duration: number) => {
            if (!reply) return;

            router.push({
                pathname: '/private/camera/preview',
                params: {
                    videoPath,
                    duration: String(Math.round(duration)),
                    ...commentReplyRouteParams(reply, currentSticker()),
                },
            });
        },
        [reply, router, currentSticker],
    );

    const clearTimer = () => {
        if (recordingTimer.current) {
            clearInterval(recordingTimer.current);
            recordingTimer.current = null;
        }
    };

    const finishRecording = useCallback(async () => {
        if (!camera.current || isFinishing.current) return;

        isFinishing.current = true;
        clearTimer();

        try {
            await camera.current.stopRecording();
        } catch (error) {
            isFinishing.current = false;
            console.error('Failed to stop recording:', error);
        }

        setIsRecording(false);
        setIsPaused(false);
        zoom.value = withSpring(1);
    }, []);

    const startTimer = useCallback(() => {
        clearTimer();
        recordingTimer.current = setInterval(() => {
            const elapsed = Math.floor(
                (Date.now() - recordingStartTime.current - pausedDuration.current) / 1000,
            );
            setRecordingDuration(elapsed);

            if (elapsed >= MAX_DURATION) {
                finishRecording();
            }
        }, 100);
    }, [finishRecording]);

    const startRecording = useCallback(async () => {
        if (!camera.current || isFinishing.current) return;

        try {
            if (isPaused) {
                await camera.current.resumeRecording();

                if (lastPauseTime.current > 0) {
                    pausedDuration.current += Date.now() - lastPauseTime.current;
                    lastPauseTime.current = 0;
                }

                setIsRecording(true);
                setIsPaused(false);
                startTimer();
                return;
            }

            if (isRecording) return;

            recordingStartTime.current = Date.now();
            pausedDuration.current = 0;
            lastPauseTime.current = 0;
            setRecordingDuration(0);
            setIsRecording(true);
            setHasRecordedContent(true);
            startTimer();

            camera.current.startRecording({
                flash,
                onRecordingFinished: (video) => {
                    isFinishing.current = false;
                    setHasRecordedContent(false);
                    setRecordingDuration(0);
                    goToPreview(video.path, video.duration);
                },
                onRecordingError: (error) => {
                    isFinishing.current = false;
                    clearTimer();
                    setIsRecording(false);
                    setIsPaused(false);
                    setHasRecordedContent(false);

                    if (error.code !== 'capture/recording-canceled') {
                        Alert.alert('Recording Error', error.message);
                    }
                },
            });
        } catch (error) {
            console.error('Failed to start recording:', error);
            Alert.alert('Error', 'Failed to start recording');
            clearTimer();
            setIsRecording(false);
            setIsPaused(false);
        }
    }, [isPaused, isRecording, flash, goToPreview, startTimer]);

    const pauseRecording = useCallback(async () => {
        if (!camera.current || !isRecording || isFinishing.current) return;

        try {
            await camera.current.pauseRecording();
            clearTimer();
            lastPauseTime.current = Date.now();
            setIsRecording(false);
            setIsPaused(true);
        } catch (error) {
            console.error('Failed to pause recording:', error);
        }
    }, [isRecording]);

    const handleClose = () => {
        if (isRecording || isPaused) {
            Alert.alert('Discard video reply?', 'Your recording will be lost.', [
                { text: 'Keep recording', style: 'cancel' },
                {
                    text: 'Discard',
                    style: 'destructive',
                    onPress: async () => {
                        clearTimer();
                        try {
                            await camera.current?.cancelRecording();
                        } catch {}
                        router.back();
                    },
                },
            ]);
            return;
        }

        router.back();
    };

    const showLibraryPermissionAlert = () => {
        Alert.alert(
            'Permission Required',
            'Please enable Photo Library access in your device settings to upload videos.',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ],
        );
    };

    const handleUpload = async () => {
        if (isRecording || isPaused) return;

        try {
            if (Platform.OS === 'android') {
                const { granted } = await requestPermissionsAsync();
                if (!granted) {
                    showLibraryPermissionAlert();
                    return;
                }
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['videos'],
                allowsEditing: true,
                exif: false,
                aspect: [9, 16],
                quality: 1,
                selectionLimit: 1,
                videoMaxDuration: MAX_DURATION,
            });

            const asset = result.assets?.[0];

            if (!asset) return;

            if (asset.duration && asset.duration / 1000 > MAX_DURATION + 1) {
                Alert.alert('Video too long', 'Video replies can be up to 3 minutes long.');
                return;
            }

            goToPreview(asset.uri, asset.duration ? asset.duration / 1000 : 0);
        } catch (error) {
            console.error('Error accessing media library:', error);
            Alert.alert('Error', 'Failed to access photo library. Please try again.');
        }
    };

    const handleStickerLayout = (event: LayoutChangeEvent) => {
        stickerHeight.value = event.nativeEvent.layout.height;
    };

    const markStickerMoved = () => setHasMovedSticker(true);

    const toggleCamera = () => {
        if (hasRecordedContent) return;
        setCameraPosition((prev) => (prev === 'front' ? 'back' : 'front'));
    };

    const stickerPan = Gesture.Pan()
        .onStart(() => {
            'worklet';
            panStartX.value = centerX.value;
            panStartY.value = centerY.value;
        })
        .onUpdate((event) => {
            'worklet';
            centerX.value = clamp(panStartX.value + event.translationX, MIN_X, MAX_X);
            centerY.value = clamp(panStartY.value + event.translationY, MIN_Y, MAX_Y);
        })
        .onEnd(() => {
            'worklet';
            runOnJS(markStickerMoved)();
        });

    const stickerPinch = Gesture.Pinch()
        .onStart(() => {
            'worklet';
            pinchStartScale.value = stickerScale.value;
        })
        .onUpdate((event) => {
            'worklet';
            stickerScale.value = clamp(pinchStartScale.value * event.scale, 0.5, 2);
        })
        .onEnd(() => {
            'worklet';
            runOnJS(markStickerMoved)();
        });

    const stickerGesture = Gesture.Simultaneous(stickerPan, stickerPinch);

    const cameraPinch = Gesture.Pinch()
        .onBegin(() => {
            'worklet';
            zoomOffset.value = zoom.value;
            cancelAnimation(zoomIndicatorOpacity);
            zoomIndicatorOpacity.value = withTiming(1, { duration: 200 });
        })
        .onUpdate((event) => {
            'worklet';
            zoom.value = clampZoom(zoomOffset.value * event.scale);
        })
        .onEnd(() => {
            'worklet';
            zoomIndicatorOpacity.value = withDelay(1500, withTiming(0, { duration: 200 }));
        });

    const cameraDoubleTap = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            'worklet';
            runOnJS(toggleCamera)();
        });

    const cameraGestures = Gesture.Race(cameraDoubleTap, cameraPinch);

    const recordGesture = Gesture.Tap()
        .maxDuration(99999999)
        .onBegin(() => {
            'worklet';
            runOnJS(startRecording)();
        })
        .onFinalize((_, success) => {
            'worklet';
            if (success) {
                runOnJS(pauseRecording)();
            }
        });

    if (!reply) {
        return (
            <View style={[styles.container, styles.centered]}>
                <Stack.Screen options={{ headerShown: false }} />
                <Text style={styles.permissionTitle}>This comment is no longer available</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.permissionBackButton}>
                    <Text style={styles.permissionBackText}>Go back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    if (!hasPermission || !hasMicPermission) {
        const message =
            !hasPermission && !hasMicPermission
                ? 'Camera and microphone access required'
                : !hasPermission
                  ? 'Camera access required'
                  : 'Microphone access required';

        return (
            <View style={[styles.container, styles.centered]}>
                <StatusBar style="light" />
                <Stack.Screen options={{ headerShown: false }} />
                <Ionicons
                    name={!hasPermission ? 'videocam-off-outline' : 'mic-off-outline'}
                    size={48}
                    color="rgba(255, 255, 255, 0.9)"
                />
                <Text style={styles.permissionTitle}>{message}</Text>
                <Text style={styles.permissionSubtext}>
                    Video replies record your video and audio with the comment on screen. Allow
                    access to continue.
                </Text>
                {permissionsDenied ? (
                    <PressableHaptics
                        onPress={() => Linking.openSettings()}
                        style={styles.permissionButton}>
                        <Text style={styles.permissionButtonText}>Open Settings</Text>
                    </PressableHaptics>
                ) : (
                    <PressableHaptics onPress={requestPermissions} style={styles.permissionButton}>
                        <Text style={styles.permissionButtonText}>Allow Access</Text>
                    </PressableHaptics>
                )}
                <TouchableOpacity onPress={() => router.back()} style={styles.permissionBackButton}>
                    <Text style={styles.permissionBackText}>Not now</Text>
                </TouchableOpacity>
            </View>
        );
    }

    if (!device) {
        return (
            <View style={[styles.container, styles.centered]}>
                <Stack.Screen options={{ headerShown: false }} />
                <Text style={styles.permissionTitle}>No camera device found</Text>
            </View>
        );
    }

    const progress = Math.min(recordingDuration / MAX_DURATION, 1);

    return (
        <GestureHandlerRootView style={styles.container}>
            <StatusBar style="light" />
            <Stack.Screen options={{ headerShown: false }} />

            <GestureDetector gesture={cameraGestures}>
                <View style={StyleSheet.absoluteFill}>
                    {isFocused && (
                        <ReanimatedCamera
                            ref={camera}
                            style={StyleSheet.absoluteFill}
                            device={device}
                            isActive={isFocused}
                            video={true}
                            audio={hasMicPermission}
                            photo={false}
                            animatedProps={animatedCameraProps}
                        />
                    )}
                    <LinearGradient
                        colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.45)']}
                        locations={[0, 0.45, 1]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />
                </View>
            </GestureDetector>

            <GestureDetector gesture={stickerGesture}>
                <Reanimated.View
                    onLayout={handleStickerLayout}
                    style={[styles.sticker, stickerStyle]}
                    accessible={true}
                    accessibilityLabel={`Comment sticker. Reply to ${reply.replyUsername}'s comment`}
                    accessibilityHint="Drag to move, pinch to resize">
                    <CommentReplyStickerCard
                        username={reply.replyUsername}
                        avatar={reply.replyAvatar}
                        caption={reply.replyCaption}
                        hasMedia={reply.replyHasMedia === '1'}
                        width={STICKER_WIDTH}
                    />
                </Reanimated.View>
            </GestureDetector>

            <Reanimated.View
                style={[styles.zoomIndicator, zoomIndicatorStyle]}
                pointerEvents="none">
                <Ionicons name="search" size={14} color="#fff" />
                <Text style={styles.zoomText}>Pinch to zoom</Text>
            </Reanimated.View>

            <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
                <PressableHaptics
                    onPress={handleClose}
                    style={styles.topButton}
                    accessibilityRole="button"
                    accessibilityLabel="Close">
                    <Ionicons name="close" size={28} color="#fff" />
                </PressableHaptics>

                <View style={styles.badge}>
                    <Ionicons name="videocam" size={16} color="#fff" />
                    <Text style={styles.badgeText}>Video reply</Text>
                </View>

                <PressableHaptics
                    onPress={() => setFlash((prev) => (prev === 'off' ? 'on' : 'off'))}
                    style={styles.topButton}
                    accessibilityRole="button"
                    accessibilityLabel={flash === 'off' ? 'Turn flash on' : 'Turn flash off'}>
                    <Ionicons
                        name={flash === 'off' ? 'flash-off' : 'flash'}
                        size={22}
                        color="#fff"
                    />
                </PressableHaptics>
            </View>

            {!hasMovedSticker && !hasRecordedContent && (
                <View style={[styles.hintPill, { top: insets.top + 72 }]} pointerEvents="none">
                    <Text style={styles.hintText}>Drag or pinch the comment to place it</Text>
                </View>
            )}

            <View style={[styles.bottomContainer, { paddingBottom: insets.bottom + 24 }]}>
                {(isRecording || isPaused) && (
                    <View style={styles.recordingIndicator}>
                        <View
                            style={[styles.recordingDot, isPaused && styles.recordingDotPaused]}
                        />
                        <Text style={styles.recordingTime}>
                            {formatDuration(recordingDuration)} / {formatDuration(MAX_DURATION)}
                        </Text>
                    </View>
                )}

                {(isRecording || isPaused) && (
                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                    </View>
                )}

                <View style={styles.bottomControls}>
                    {hasRecordedContent ? (
                        <View style={styles.sideButton} />
                    ) : (
                        <PressableHaptics
                            onPress={handleUpload}
                            style={styles.sideButton}
                            accessibilityRole="button"
                            accessibilityLabel="Upload a video">
                            <Ionicons name="images" size={26} color="#fff" />
                            <Text style={styles.sideButtonText}>Upload</Text>
                        </PressableHaptics>
                    )}

                    <GestureDetector gesture={recordGesture}>
                        <View
                            style={styles.recordButtonWrap}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Press and hold to record">
                            <View
                                style={[
                                    styles.recordButton,
                                    isRecording && styles.recordButtonActive,
                                    isPaused && styles.recordButtonPaused,
                                ]}>
                                <View
                                    style={[
                                        styles.recordButtonInner,
                                        isRecording && styles.recordButtonInnerActive,
                                        isPaused && styles.recordButtonInnerPaused,
                                    ]}
                                />
                            </View>
                            <Text style={styles.recordHint}>
                                {isRecording
                                    ? 'Release to pause'
                                    : isPaused
                                      ? 'Hold to resume'
                                      : 'Hold to record'}
                            </Text>
                        </View>
                    </GestureDetector>

                    {hasRecordedContent ? (
                        <PressableHaptics
                            onPress={finishRecording}
                            style={styles.nextButton}
                            accessibilityRole="button"
                            accessibilityLabel="Finish recording">
                            <Ionicons name="checkmark" size={32} color="#fff" />
                        </PressableHaptics>
                    ) : (
                        <PressableHaptics
                            onPress={toggleCamera}
                            style={styles.sideButton}
                            accessibilityRole="button"
                            accessibilityLabel="Flip camera">
                            <Ionicons name="camera-reverse" size={28} color="#fff" />
                            <Text style={styles.sideButtonText}>Flip</Text>
                        </PressableHaptics>
                    )}
                </View>
            </View>
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
    },
    centered: {
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
        gap: 16,
    },
    permissionTitle: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
    },
    permissionSubtext: {
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    permissionButton: {
        backgroundColor: '#F02C56',
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 24,
        marginTop: 8,
    },
    permissionButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
    },
    permissionBackButton: {
        paddingVertical: 10,
    },
    permissionBackText: {
        color: 'rgba(255, 255, 255, 0.6)',
        fontSize: 14,
        fontWeight: '600',
    },
    sticker: {
        position: 'absolute',
        left: 0,
        top: 0,
        zIndex: 5,
    },
    topBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        zIndex: 10,
    },
    topButton: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.3)',
        borderRadius: 22,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F02C56',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        gap: 6,
    },
    badgeText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
    },
    hintPill: {
        position: 'absolute',
        alignSelf: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 16,
        zIndex: 6,
    },
    hintText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    zoomIndicator: {
        position: 'absolute',
        top: '45%',
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        zIndex: 4,
    },
    zoomText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '700',
    },
    bottomContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 10,
    },
    recordingIndicator: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 12,
    },
    recordingDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#ff0000',
    },
    recordingDotPaused: {
        backgroundColor: '#FFA500',
    },
    recordingTime: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
    },
    progressTrack: {
        height: 4,
        marginHorizontal: 30,
        marginBottom: 20,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        backgroundColor: '#F02C56',
    },
    bottomControls: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 30,
    },
    sideButton: {
        width: 70,
        alignItems: 'center',
        gap: 4,
    },
    sideButtonText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
    },
    recordButtonWrap: {
        alignItems: 'center',
        gap: 12,
    },
    recordButton: {
        width: 76,
        height: 76,
        borderRadius: 38,
        borderWidth: 4,
        borderColor: '#fff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    recordButtonActive: {
        borderColor: '#F02C56',
    },
    recordButtonPaused: {
        borderColor: '#FFA500',
    },
    recordButtonInner: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#F02C56',
    },
    recordButtonInnerActive: {
        width: 28,
        height: 28,
        borderRadius: 6,
    },
    recordButtonInnerPaused: {
        width: 28,
        height: 28,
        borderRadius: 6,
        backgroundColor: '#FFA500',
    },
    recordHint: {
        color: 'rgba(255, 255, 255, 0.9)',
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'center',
    },
    nextButton: {
        width: 56,
        height: 56,
        marginHorizontal: 7,
        borderRadius: 28,
        backgroundColor: '#F02C56',
        justifyContent: 'center',
        alignItems: 'center',
    },
});
