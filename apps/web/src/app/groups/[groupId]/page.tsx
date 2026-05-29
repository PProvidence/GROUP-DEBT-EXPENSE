import { GroupDetailClient } from '../../../components/group-detail-client';

export default function GroupPage({ params }: { params: { groupId: string } }) {
  return <GroupDetailClient groupId={params.groupId} />;
}
