import { AppApi } from "@/api";
import useSWR from "swr";

export const useCommentReplyList = (parentId: number | null) => {
  return useSWR(
    parentId ? ["comment-replies", parentId] : null,
    () => AppApi.Comment.getCommentReplyList({ parentId: parentId! }),
  );
};
