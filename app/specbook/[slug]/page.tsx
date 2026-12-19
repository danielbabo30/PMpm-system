import SpecView from '../_components/SpecView';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <SpecView slug={slug} />;
}
