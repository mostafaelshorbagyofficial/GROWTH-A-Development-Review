export default function DashboardLoading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-24 rounded-2xl bg-[#E6EFE9]/70" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="h-28 rounded-xl bg-white border border-[#E2DDD0]" />
        <div className="h-28 rounded-xl bg-white border border-[#E2DDD0]" />
        <div className="h-28 rounded-xl bg-white border border-[#E2DDD0]" />
      </div>
      <div className="h-64 rounded-xl bg-white border border-[#E2DDD0]" />
    </div>
  );
}
