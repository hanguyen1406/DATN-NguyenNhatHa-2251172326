import SecureChapterReader from "@/components/nettrom/chuong/secure-chapter-reader";

export default function Chapter({
  params,
  searchParams,
}: {
  params: { chapterId: string };
  searchParams: { preview?: string | string[] };
}) {
  return (
    <SecureChapterReader
      chapterId={params.chapterId}
      previewRequested={searchParams.preview === "1"}
    />
  );
}
