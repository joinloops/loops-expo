import Avatar from '@/components/Avatar';
import { PressableHaptics } from '@/components/ui/PressableHaptics';
import { useTheme } from '@/contexts/ThemeContext';
import { fetchCommentVideoReplies } from '@/utils/requests';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import tw from 'twrnc';

type Props = {
    videoId: string;
    commentId: string;
    count: number;
    onOpen: (video: any) => void;
};

export default function CommentVideoReplies({ videoId, commentId, count, onOpen }: Props) {
    const [expanded, setExpanded] = useState(false);
    const { colorScheme } = useTheme();
    const isDark = colorScheme === 'dark';

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } =
        useInfiniteQuery({
            queryKey: ['commentVideoReplies', videoId, commentId],
            queryFn: ({ pageParam }) => fetchCommentVideoReplies(videoId, commentId, pageParam),
            getNextPageParam: (lastPage) => lastPage?.meta?.next_cursor ?? undefined,
            initialPageParam: null as string | null,
            enabled: expanded,
        });

    const videos = data?.pages?.flatMap((page) => page?.data ?? []) ?? [];

    return (
        <View style={tw`mt-2`}>
            <PressableHaptics
                onPress={() => setExpanded((prev) => !prev)}
                style={tw`flex-row items-center gap-1.5 self-start`}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={
                    expanded
                        ? 'Hide video replies'
                        : `Show ${count} video ${count === 1 ? 'reply' : 'replies'}`
                }>
                <Ionicons name="videocam" size={14} color="#F02C56" />
                <Text style={tw`text-[13px] font-semibold text-[#F02C56]`}>
                    {expanded
                        ? 'Hide video replies'
                        : `${count} video ${count === 1 ? 'reply' : 'replies'}`}
                </Text>
            </PressableHaptics>

            {expanded && isLoading && (
                <ActivityIndicator
                    size="small"
                    color={isDark ? '#666' : '#999'}
                    style={tw`mt-2 self-start`}
                />
            )}

            {expanded && isError && (
                <Text style={tw`text-[13px] text-gray-500 dark:text-gray-400 mt-2`}>
                    Video replies failed to load
                </Text>
            )}

            {expanded && !isLoading && !isError && (
                <FlatList
                    horizontal
                    data={videos}
                    keyExtractor={(video) => String(video.id)}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={tw`gap-2 pt-2 pr-2`}
                    onEndReachedThreshold={0.5}
                    onEndReached={() => {
                        if (hasNextPage && !isFetchingNextPage) {
                            fetchNextPage();
                        }
                    }}
                    ListEmptyComponent={
                        <Text style={tw`text-[13px] text-gray-500 dark:text-gray-400`}>
                            No video replies yet
                        </Text>
                    }
                    ListFooterComponent={
                        isFetchingNextPage ? (
                            <View style={tw`h-[128px] justify-center px-2`}>
                                <ActivityIndicator size="small" color={isDark ? '#666' : '#999'} />
                            </View>
                        ) : null
                    }
                    renderItem={({ item: video }) => (
                        <PressableHaptics
                            onPress={() => onOpen(video)}
                            style={tw`w-[72px] h-[128px] rounded-lg overflow-hidden bg-gray-200 dark:bg-gray-800`}
                            accessibilityRole="button"
                            accessibilityLabel={`Video reply by ${video.account?.username ?? 'unknown'}`}>
                            <Image
                                source={{ uri: video.media?.thumbnail }}
                                style={tw`w-full h-full`}
                                contentFit="cover"
                                transition={150}
                            />
                            <LinearGradient
                                colors={['transparent', 'rgba(0,0,0,0.7)']}
                                style={tw`absolute bottom-0 left-0 right-0 h-10`}
                                pointerEvents="none"
                            />
                            <View
                                style={tw`absolute bottom-1 left-1 right-1 flex-row items-center gap-1`}
                                pointerEvents="none">
                                <Avatar url={video.account?.avatar} width={16} />
                                <Text
                                    style={tw`flex-1 text-[10px] font-semibold text-white`}
                                    numberOfLines={1}>
                                    {video.account?.username}
                                </Text>
                            </View>
                        </PressableHaptics>
                    )}
                />
            )}
        </View>
    );
}
