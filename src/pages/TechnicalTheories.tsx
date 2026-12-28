import {
  Alert,
  Box,
  Chip,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useMemo } from 'react'

import {
  CopySection,
  PathLinks,
  ZoomFigure,
  GuideLinks,
} from '../components/guide/GuideTools'
import { useLocale } from '../i18n'
import TheoryDiagram from '../components/TheoryDiagram'
import GuideLayout, {
  GuideBullets,
  GuideRelatedCard,
  GuideSignalList,
  GuideSimpleTable,
  GuideStatCard,
} from '../components/guide/GuideLayout'
import { GUIDE_SCROLL_MARGIN } from '../components/guide/shared'
import {
  useTheoriesContent,
  type TheoriesContent,
  type Theory,
  type TheorySection,
} from '../i18n/theories'

function TheorySectionBlock({
  section,
  labelJoin,
}: {
  section: TheorySection
  labelJoin: string
}) {
  const hasDiagram = Boolean(section.diagram)
  return (
    <Stack sx={{ gap: 2.25 }}>
      <Box
        sx={
          hasDiagram
            ? {
                display: 'grid',
                gap: 2.5,
                gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 410px' },
                alignItems: 'start',
              }
            : undefined
        }
      >
        <Stack sx={{ gap: 1.25, minWidth: 0 }}>
          <Typography
            variant="subtitle1"
            component="h4"
            sx={{ fontWeight: 600 }}
          >
            {section.title}
          </Typography>
          <Stack sx={{ gap: 1.25 }}>
            {section.body.map((paragraph) => (
              <Typography
                key={paragraph}
                variant="body2"
                color="text.secondary"
                sx={{ lineHeight: 1.75 }}
              >
                {paragraph}
              </Typography>
            ))}
          </Stack>
        </Stack>

        {section.diagram ? (
          <Stack sx={{ gap: 0.75, minWidth: 0 }}>
            <ZoomFigure title={section.title}>
              <TheoryDiagram id={section.diagram} />
            </ZoomFigure>
            {section.caption ? (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ lineHeight: 1.55 }}
              >
                {section.caption}
              </Typography>
            ) : null}
          </Stack>
        ) : null}
      </Box>

      {section.points ? (
        <GuideSignalList
          items={section.points}
          labelJoin={labelJoin}
          columns={section.points.length === 3 ? 3 : 2}
        />
      ) : null}
    </Stack>
  )
}

function TheoryArticle({
  theory,
  fields,
  labelJoin,
}: {
  theory: Theory
  fields: TheoriesContent['fields']
  labelJoin: string
}) {
  return (
    <Stack
      id={theory.id}
      component="article"
      sx={{
        gap: 2.5,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          flexWrap: 'wrap',
        }}
      >
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {theory.name} <CopySection id={theory.id} />
        </Typography>
        <Chip
          size="small"
          label={theory.tag}
          sx={{ bgcolor: 'surface.subtle', flexShrink: 0 }}
        />
      </Stack>

      <Typography variant="body2" color="text.secondary">
        {theory.lede}
      </Typography>

      {theory.sections.map((section) => (
        <Paper
          key={section.title}
          variant="outlined"
          sx={{ p: { xs: 2, sm: 2.5 }, borderColor: 'surface.border' }}
        >
          <TheorySectionBlock section={section} labelJoin={labelJoin} />
        </Paper>
      ))}

      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        }}
      >
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 2, sm: 2.25 },
            borderColor: 'surface.border',
            bgcolor: 'surface.subtle',
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1.5 }}>
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 3,
                height: 14,
                borderRadius: '2px',
                bgcolor: 'primary.main',
                flexShrink: 0,
              }}
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {theory.playbook.title}
            </Typography>
          </Stack>
          <GuideSignalList
            items={theory.playbook.steps}
            labelJoin={labelJoin}
            numbered
          />
        </Paper>

        <Paper
          variant="outlined"
          sx={{ p: { xs: 2, sm: 2.25 }, borderColor: 'surface.border' }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1.5 }}>
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 3,
                height: 14,
                borderRadius: '2px',
                bgcolor: 'signal.main',
                flexShrink: 0,
              }}
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {fields.pitfalls}
            </Typography>
          </Stack>
          <GuideBullets items={theory.pitfalls} divided tone="caution" />
        </Paper>
      </Box>

      <Alert severity="info" variant="outlined">
        {theory.summary}
      </Alert>
    </Stack>
  )
}

function PathSection({ path }: { path: TheoriesContent['path'] }) {
  return (
    <Stack
      id={path.id}
      component="section"
      sx={{
        gap: 1.5,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
        {path.title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {path.intro}
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
        }}
      >
        {path.steps.map((step, i) => (
          <Paper
            key={step.title}
            variant="outlined"
            sx={{ p: 2, borderColor: 'surface.border' }}
          >
            <Stack
              direction="row"
              sx={{
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                mb: 1,
              }}
            >
              <Typography sx={{ fontWeight: 600 }}>{step.title}</Typography>
              <Chip
                size="small"
                label={String(i + 1)}
                sx={{ bgcolor: 'surface.subtle', flexShrink: 0 }}
              />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {step.body}
            </Typography>
            <PathLinks ids={step.links} />
          </Paper>
        ))}
      </Box>
      <Paper
        variant="outlined"
        sx={{ p: 2, borderColor: 'surface.border', bgcolor: 'surface.subtle' }}
      >
        <Typography sx={{ fontWeight: 600, mb: 1 }}>
          {path.toolboxTitle}
        </Typography>
        <GuideBullets items={path.toolboxItems} />
      </Paper>
    </Stack>
  )
}

function CompareSection({ compare }: { compare: TheoriesContent['compare'] }) {
  return (
    <Stack
      id={compare.id}
      component="section"
      sx={{
        gap: 2,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack sx={{ gap: 0.75 }}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {compare.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {compare.intro}
        </Typography>
      </Stack>
      {compare.tables.map((table) => (
        <Paper
          key={table.title}
          variant="outlined"
          sx={{ p: 2, borderColor: 'surface.border' }}
        >
          <Typography sx={{ fontWeight: 600, mb: 1.25 }}>
            {table.title}
          </Typography>
          <GuideSimpleTable headers={table.headers} rows={table.rows} />
        </Paper>
      ))}
    </Stack>
  )
}

function ChartStudy({ study }: { study: TheoriesContent['study'] }) {
  const prices = [
    128, 101, 115, 82, 108, 89, 101, 82, 99, 90, 54, 37, 56, 79, 63, 46, 25,
  ]
  const volumes = [
    18, 29, 16, 28, 22, 15, 14, 25, 16, 19, 51, 35, 20, 12, 23, 30, 39,
  ]
  return (
    <Stack
      component="section"
      id="case"
      sx={{ scrollMarginTop: GUIDE_SCROLL_MARGIN, gap: 1.5 }}
    >
      <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
        {study.title} <CopySection id="case" />
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {study.intro}
      </Typography>
      <ZoomFigure title={study.title}>
        <Paper
          variant="outlined"
          sx={{
            px: 2,
            py: 1,
            bgcolor: 'surface.subtle',
            color: 'primary.main',
          }}
        >
          <svg
            viewBox="0 0 600 210"
            role="img"
            aria-label={study.intro}
            style={{ width: '100%', display: 'block' }}
          >
            <path
              d="M12 82H588"
              stroke="currentColor"
              strokeDasharray="5 5"
              opacity=".65"
            />
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinejoin="round"
              points={prices
                .map((y, i) => [20 + i * 35, y].join(','))
                .join(' ')}
            />
            {volumes.map((h, i) => (
              <rect
                key={i}
                x={10 + i * 35}
                y={200 - h}
                height={h}
                width="20"
                fill="currentColor"
                opacity={i === 10 ? 1 : 0.4}
              />
            ))}
            {[7, 10, 13].map((i, j) => (
              <g key={i} fill="currentColor">
                <circle cx={20 + 35 * i} cy={prices[i]} r="5" />
                <text
                  x={20 + 35 * i}
                  y={prices[i] + (j === 2 ? 27 : -13)}
                  fontSize="18"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {'ABC'[j]}
                </text>
              </g>
            ))}
          </svg>
        </Paper>
      </ZoomFigure>
      {study.rows.map(([id, name, body]) => (
        <Box
          key={id}
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '160px 1fr' },
            alignItems: 'baseline',
          }}
        >
          <PathLinks ids={[[id, name]]} />
          <Typography variant="body2">{body}</Typography>
        </Box>
      ))}
      <Typography variant="body2" color="text.secondary">
        {study.note}
      </Typography>
    </Stack>
  )
}

/**
 * Reference board for mainstream technical-analysis theories: each school with
 * principle, concepts, chart readings and a schematic. Copy lives in
 * `i18n/theories` so it stays out of the main message bundle.
 */
function TechnicalTheoriesView({ content }: { content: TheoriesContent }) {
  const zh = useLocale() === 'zh'
  const entries = useMemo(
    () => [
      { id: content.path.id, label: content.path.label },
      { id: 'case', label: content.study.title },
      { id: content.overview.id, label: content.overview.label },
      ...content.theories.map((t) => ({ id: t.id, label: t.name })),
      { id: content.compare.id, label: content.compare.label },
      { id: content.combine.id, label: content.combine.label },
    ],
    [content],
  )

  return (
    <GuideLayout tocLabel={content.tocLabel} entries={entries}>
      <Stack sx={{ gap: 1 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
          {content.title}
        </Typography>
        <Typography color="text.secondary">{content.lede}</Typography>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
        }}
      >
        {content.stats.map((stat) => (
          <GuideStatCard
            key={stat.label}
            value={stat.value}
            label={stat.label}
          />
        ))}
      </Box>

      <Alert severity="warning" variant="outlined">
        {content.principle}
      </Alert>

      <GuideLinks
        links={[
          ['/discipline#recipes', zh ? '交易配方' : 'Trade setups'],
          ['/indicators#volume', zh ? '成交量' : 'Volume'],
        ]}
      />
      <PathSection path={content.path} />
      <ChartStudy study={content.study} />

      <Divider />

      <Stack
        id={content.overview.id}
        component="section"
        sx={{
          gap: 1.5,
          scrollMarginTop: GUIDE_SCROLL_MARGIN,
        }}
      >
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {content.overview.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {content.overview.intro}
        </Typography>
        <GuideSimpleTable
          headers={content.overview.headers}
          rows={content.overview.rows}
        />
      </Stack>

      {content.theories.map((theory) => (
        <Stack key={theory.id} sx={{ gap: 3 }}>
          <Divider />
          <TheoryArticle
            theory={theory}
            fields={content.fields}
            labelJoin={content.labelJoin}
          />
        </Stack>
      ))}

      <Divider />
      <CompareSection compare={content.compare} />

      <Divider />

      <Stack
        id={content.combine.id}
        component="section"
        sx={{
          gap: 1.5,
          scrollMarginTop: GUIDE_SCROLL_MARGIN,
        }}
      >
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {content.combine.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {content.combine.intro}
        </Typography>
        <GuideSimpleTable
          headers={content.combine.headers}
          rows={content.combine.rows}
        />
        <Alert severity="info" variant="outlined">
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
            {content.combine.noteTitle}
          </Typography>
          <GuideBullets items={content.combine.noteItems} />
        </Alert>
      </Stack>

      <GuideRelatedCard related={content.related} />

      <Paper variant="outlined" sx={{ p: 2.5, borderColor: 'surface.border' }}>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
          {content.closing.label}
        </Typography>
        <Typography
          variant="h6"
          sx={{ fontWeight: 600, color: 'primary.main', mb: 1.5 }}
        >
          {content.closing.oneLiner}
        </Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {content.closing.chips.map((label) => (
            <Chip
              key={label}
              size="small"
              label={label}
              sx={{ bgcolor: 'surface.subtle' }}
            />
          ))}
        </Stack>
      </Paper>

      <Typography variant="caption" color="text.disabled">
        {content.closing.disclaimer}
      </Typography>
    </GuideLayout>
  )
}

export default function TechnicalTheories() {
  const content = useTheoriesContent()
  if (!content) return null
  return <TechnicalTheoriesView content={content} />
}
