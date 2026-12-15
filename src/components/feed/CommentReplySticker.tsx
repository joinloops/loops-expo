import Avatar from '@/components/Avatar';
import type { CommentReplySticker } from '@/types/commentVideoReply';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

export const STICKER_WIDTH_RATIO = 0.62;

type CardProps = {
    username?: string | null;
    avatar?: string | null;
    caption?: string | null;
    hasMedia?: boolean;
    isAvailable?: boolean;
    width: number;
};

export function stickerBodyText(
    caption?: string | null,
    hasMedia?: boolean,
    isAvailable: boolean = true,
): string {
    if (!isAvailable) return 'This comment is no longer available';
    if (caption && caption.trim().length) return caption.trim();
    if (hasMedia) return 'GIF';
    return '';
}

export function CommentReplyStickerCard({
    username,
    avatar,
    caption,
    hasMedia,
    isAvailable = true,
    width,
}: CardProps) {
    const label = isAvailable && username ? `Reply to ${username}'s comment` : 'Reply to a comment';
    const body = stickerBodyText(caption, hasMedia, isAvailable);

    return (
        <View style={[styles.card, { width }]}>
            <View style={styles.header}>
                {isAvailable && avatar ? (
                    <Avatar url={avatar} width={18} />
                ) : (
                    <Ionicons name="chatbubble" size={14} color="#8A8A8E" />
                )}
                <Text style={styles.label} numberOfLines={1}>
                    {label}
                </Text>
            </View>
            {!!body && (
                <Text style={[styles.body, !isAvailable && styles.bodyMuted]} numberOfLines={3}>
                    {body}
                </Text>
            )}
        </View>
    );
}

type OverlayProps = Omit<CardProps, 'width'> & {
    sticker: CommentReplySticker;
    containerWidth: number;
    containerHeight: number;
    onPress?: () => void;
    hidden?: boolean;
};

export function CommentReplyOverlay({
    sticker,
    containerWidth,
    containerHeight,
    onPress,
    hidden = false,
    ...card
}: OverlayProps) {
    const [size, setSize] = useState({ width: 0, height: 0 });

    const handleLayout = useCallback((event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((prev) =>
            Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
                ? prev
                : { width, height },
        );
    }, []);

    if (!containerWidth || !containerHeight) return null;

    const left = sticker.x * containerWidth - size.width / 2;
    const top = sticker.y * containerHeight - size.height / 2;
    const label = stickerBodyText(card.caption, card.hasMedia, card.isAvailable);

    return (
        <View
            pointerEvents={hidden ? 'none' : 'box-none'}
            style={[StyleSheet.absoluteFill, { opacity: hidden ? 0 : 1 }]}>
            <Pressable
                onPress={onPress}
                disabled={!onPress}
                onLayout={handleLayout}
                accessibilityRole={onPress ? 'button' : 'text'}
                accessibilityLabel={
                    card.username
                        ? `Reply to ${card.username}'s comment. ${label}`
                        : `Reply to a comment. ${label}`
                }
                accessibilityHint={onPress ? 'Opens the original video' : undefined}
                style={[
                    styles.positioned,
                    {
                        left,
                        top,
                        opacity: size.width ? 1 : 0,
                        transform: [{ scale: sticker.scale }],
                    },
                ]}>
                <CommentReplyStickerCard {...card} width={containerWidth * STICKER_WIDTH_RATIO} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    positioned: {
        position: 'absolute',
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    label: {
        flexShrink: 1,
        color: '#8A8A8E',
        fontSize: 12,
        fontWeight: '600',
    },
    body: {
        marginTop: 4,
        color: '#111',
        fontSize: 15,
        fontWeight: '700',
        lineHeight: 20,
    },
    bodyMuted: {
        color: '#8A8A8E',
        fontWeight: '500',
        fontStyle: 'italic',
    },
});
