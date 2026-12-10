import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { Card } from '@/components/common';
import type { OutputTrendPoint } from '@/types';

interface OutputTrendChartProps {
  data: OutputTrendPoint[];
}

export function OutputTrendChart({ data }: OutputTrendChartProps) {
  return (
    <Card
      title="Production Progress Overview"
      subtitle="Daily planned target vs. actual units produced"
      action={
        <Link
          to="/reports"
          className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
        >
          <span>Output Reports</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            barGap={6}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#DCE5EA"
              vertical={false}
            />
            <XAxis
              dataKey="dateLabel"
              tick={{ fill: '#64748B', fontSize: 12 }}
              axisLine={{ stroke: '#DCE5EA' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#64748B', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                borderColor: '#DCE5EA',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#17324D',
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
              iconType="circle"
            />
            <Bar
              dataKey="plannedUnits"
              name="Planned Target"
              fill="#082850"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="actualUnits"
              name="Actual Produced"
              fill="#12A6A0"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
