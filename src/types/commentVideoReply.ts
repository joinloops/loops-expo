export interface CommentReplySticker {
    x: number;
    y: number;
    scale: number;
}

export interface CommentReplyAccount {
    id: string;
    username: string;
    avatar: string;
    name?: string;
}

export interface CommentReplyContext {
    comment_id: string | null;
    video_id: string | null;
    video_account_id: string | null;
    account: CommentReplyAccount | null;
    caption: string | null;
    has_media: boolean;
    is_available: boolean;
    sticker: CommentReplySticker;
}

export interface CommentReplyParams {
    replyCommentId: string;
    replyVideoId: string;
    replyAccountId: string;
    replyUsername: string;
    replyAvatar: string;
    replyCaption: string;
    replyHasMedia: string;
    stickerX?: string;
    stickerY?: string;
    stickerScale?: string;
}

export const DEFAULT_COMMENT_REPLY_STICKER: CommentReplySticker = {
    x: 0.5,
    y: 0.3,
    scale: 1,
};

const firstParam = (value: unknown): string | undefined => {
    if (Array.isArray(value)) return value[0] !== undefined ? String(value[0]) : undefined;
    if (value === undefined || value === null) return undefined;
    return String(value);
};

const toNumber = (value: unknown, fallback: number, min: number, max: number) => {
    const parsed = Number(firstParam(value));
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
};

export function readCommentReplyParams(
    params: Record<string, unknown>,
): (CommentReplyParams & { sticker: CommentReplySticker }) | null {
    const replyCommentId = firstParam(params.replyCommentId);

    if (!replyCommentId) return null;

    return {
        replyCommentId,
        replyVideoId: firstParam(params.replyVideoId) ?? '',
        replyAccountId: firstParam(params.replyAccountId) ?? '',
        replyUsername: firstParam(params.replyUsername) ?? '',
        replyAvatar: firstParam(params.replyAvatar) ?? '',
        replyCaption: firstParam(params.replyCaption) ?? '',
        replyHasMedia: firstParam(params.replyHasMedia) ?? '0',
        sticker: {
            x: toNumber(params.stickerX, DEFAULT_COMMENT_REPLY_STICKER.x, 0, 1),
            y: toNumber(params.stickerY, DEFAULT_COMMENT_REPLY_STICKER.y, 0, 1),
            scale: toNumber(params.stickerScale, DEFAULT_COMMENT_REPLY_STICKER.scale, 0.5, 2),
        },
    };
}

export function commentReplyRouteParams(
    reply: CommentReplyParams,
    sticker?: CommentReplySticker,
): Record<string, string> {
    return {
        replyCommentId: reply.replyCommentId,
        replyVideoId: reply.replyVideoId,
        replyAccountId: reply.replyAccountId,
        replyUsername: reply.replyUsername,
        replyAvatar: reply.replyAvatar,
        replyCaption: reply.replyCaption,
        replyHasMedia: reply.replyHasMedia,
        ...(sticker
            ? {
                  stickerX: String(sticker.x),
                  stickerY: String(sticker.y),
                  stickerScale: String(sticker.scale),
              }
            : {}),
    };
}
