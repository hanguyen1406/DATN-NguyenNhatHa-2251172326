import ChapterView from "@/components/nettrom/chuong";
import SecureChapterReader from "@/components/nettrom/chuong/secure-chapter-reader";
import { isReaderChapterId } from "@/lib/api";

export default function Chapter({
  params,
  searchParams,
}: {
  params: { chapterId: string };
  searchParams: { preview?: string | string[] };
}) {
  if (isReaderChapterId(params.chapterId)) {
    return (
      <SecureChapterReader
        chapterId={params.chapterId}
        previewRequested={searchParams.preview === "1"}
      />
    );
  }

  return <ChapterView />;
}
