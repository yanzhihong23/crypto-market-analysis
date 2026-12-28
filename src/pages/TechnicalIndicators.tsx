import {
  Alert,
  Box,
  Chip,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useMemo, type ReactNode } from 'react'

import {
  CopySection,
  PathLinks,
  ZoomFigure,
  GuideLinks,
} from '../components/guide/GuideTools'
import { useLocale } from '../i18n'
import IndicatorDiagram from '../components/IndicatorDiagram'
import GuideLayout, {
  GuideBullets,
  GuideRelatedCard,
  GuideSignalList,
  GuideSimpleTable,
  GuideStatCard,
} from '../components/guide/GuideLayout'
import {
  GUIDE_SCROLL_MARGIN,
  GUIDE_STICKY_TOP_MD,
} from '../components/guide/shared'
import { MONO_STACK } from '../fonts'
import {
  useIndicatorsContent,
  type Category,
  type Indicator,
  type IndicatorsContent,
  type MisreadItem,
} from '../i18n/indicators'

function FormulaBlock({ lines }: { lines: string[] }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        borderColor: 'surface.border',
        bgcolor: 'surface.subtle',
      }}
    >
      <Stack sx={{ gap: 0.75 }}>
        {lines.map((line) => (
          <Typography
            key={line}
            component="code"
            sx={{
              fontFamily: MONO_STACK,
              fontSize: 13,
              lineHeight: 1.55,
              color: 'text.primary',
              display: 'block',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {line}
          </Typography>
        ))}
      </Stack>
    </Paper>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack sx={{ gap: 0.75 }}>
      <Typography
        variant="caption"
        sx={{ fontWeight: 600, color: 'text.secondary', letterSpacing: 0.2 }}
      >
        {label}
      </Typography>
      {children}
    </Stack>
  )
}

function IndicatorCard({
  indicator,
  fields,
  labelJoin,
}: {
  indicator: Indicator
  fields: IndicatorsContent['fields']
  labelJoin: string
}) {
  return (
    <Paper
      id={indicator.id}
      variant="outlined"
      component="article"
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderColor: 'surface.border',
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack sx={{ gap: 2.25 }}>
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            flexWrap: 'wrap',
          }}
        >
          <Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>
            {indicator.name} <CopySection id={indicator.id} />
          </Typography>
          <Chip
            size="small"
            label={indicator.tag}
            sx={{ bgcolor: 'surface.subtle', flexShrink: 0 }}
          />
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gap: 2.5,
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 360px' },
            alignItems: 'start',
          }}
        >
          <Stack sx={{ gap: 2, minWidth: 0 }}>
            <Field label={fields.principle}>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ lineHeight: 1.7 }}
              >
                {indicator.principle}
              </Typography>
            </Field>

            <Box component="details">
              <Typography
                component="summary"
                variant="body2"
                color="primary.main"
                sx={{ cursor: 'pointer', mb: 1, display: 'list-item' }}
              >
                {fields.formula}
              </Typography>
              <FormulaBlock lines={indicator.formula} />
            </Box>

            <Field label={fields.params}>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ lineHeight: 1.65 }}
              >
                {indicator.params}
              </Typography>
            </Field>

            <Field label={fields.regime}>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ lineHeight: 1.65 }}
              >
                {indicator.regime}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                <strong>
                  {fields.avoid}
                  {labelJoin}
                </strong>
                {indicator.avoid}
              </Typography>
            </Field>
          </Stack>

          <Box
            sx={{
              position: { md: 'sticky' },
              top: { md: GUIDE_STICKY_TOP_MD },
              minWidth: 0,
            }}
          >
            <ZoomFigure title={indicator.name}>
              <IndicatorDiagram id={indicator.diagram} />
            </ZoomFigure>
          </Box>
        </Box>

        <Field label={fields.signals}>
          <GuideSignalList
            items={indicator.signals}
            labelJoin={labelJoin}
            columns={2}
          />
        </Field>

        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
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
            <Stack
              direction="row"
              sx={{ alignItems: 'center', gap: 1, mb: 1.5 }}
            >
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
                {fields.usage}
              </Typography>
            </Stack>
            <GuideBullets items={indicator.usage} divided tone="accent" />
          </Paper>

          <Paper
            variant="outlined"
            sx={{ p: { xs: 2, sm: 2.25 }, borderColor: 'surface.border' }}
          >
            <Stack
              direction="row"
              sx={{ alignItems: 'center', gap: 1, mb: 1.5 }}
            >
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
            <GuideBullets items={indicator.pitfalls} divided tone="caution" />
          </Paper>
        </Box>
      </Stack>
    </Paper>
  )
}

function CategorySection({
  category,
  fields,
  labelJoin,
}: {
  category: Category
  fields: IndicatorsContent['fields']
  labelJoin: string
}) {
  return (
    <Stack
      id={category.id}
      component="section"
      sx={{
        gap: 2,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack sx={{ gap: 0.75 }}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {category.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {category.intro}
        </Typography>
      </Stack>
      <Stack sx={{ gap: 2 }}>
        {category.indicators.map((indicator) => (
          <IndicatorCard
            key={indicator.id}
            indicator={indicator}
            fields={fields}
            labelJoin={labelJoin}
          />
        ))}
      </Stack>
    </Stack>
  )
}

function PathSection({ path }: { path: IndicatorsContent['path'] }) {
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

function CompareSection({
  compare,
}: {
  compare: IndicatorsContent['compare']
}) {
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

function DivergenceSection({
  divergence,
  labelJoin,
}: {
  divergence: IndicatorsContent['divergence']
  labelJoin: string
}) {
  return (
    <Stack
      id={divergence.id}
      component="section"
      sx={{
        gap: 2,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack sx={{ gap: 0.75 }}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {divergence.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {divergence.intro}
        </Typography>
      </Stack>

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        sx={{ gap: 2.5, alignItems: 'stretch' }}
      >
        <Stack sx={{ gap: 2, flex: 1, minWidth: 0 }}>
          <Field label={divergence.howTitle}>
            <GuideSignalList items={divergence.how} labelJoin={labelJoin} />
          </Field>

          <Typography sx={{ fontWeight: 600 }}>
            {divergence.kindsTitle}
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            }}
          >
            {divergence.kinds.map((kind) => (
              <Paper
                key={kind.title}
                variant="outlined"
                sx={{ p: 2, borderColor: 'surface.border' }}
              >
                <Typography sx={{ fontWeight: 600, mb: 1 }}>
                  {kind.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {kind.body}
                </Typography>
              </Paper>
            ))}
          </Box>

          <Field label={divergence.rulesTitle}>
            <GuideBullets items={divergence.rules} />
          </Field>

          <Alert severity="info" variant="outlined">
            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
              {divergence.noteTitle}
            </Typography>
            <GuideBullets items={divergence.noteItems} />
          </Alert>
        </Stack>

        <Box
          sx={{
            flex: { md: '0 0 320px' },
            width: { xs: '100%', md: 320 },
            alignSelf: { md: 'flex-start' },
            position: { md: 'sticky' },
            top: { md: GUIDE_STICKY_TOP_MD },
          }}
        >
          <ZoomFigure title={divergence.title}>
            <IndicatorDiagram id={divergence.diagram} />
          </ZoomFigure>
        </Box>
      </Stack>
    </Stack>
  )
}

function MisreadCard({ item }: { item: MisreadItem }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderColor: 'surface.border' }}>
      <Typography sx={{ fontWeight: 600, mb: 1.5 }}>{item.title}</Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: {
            xs: '1fr',
            lg: 'minmax(0, 520px) minmax(0, 1fr)',
          },
          alignItems: 'center',
        }}
      >
        <ZoomFigure title={item.title}>
          <IndicatorDiagram
            id={item.diagram}
            okLabel={item.okLabel}
            badLabel={item.badLabel}
          />
        </ZoomFigure>
        <Stack sx={{ gap: 1.5, minWidth: 0 }}>
          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderColor: 'surface.border',
              bgcolor: 'surface.subtle',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                color: 'market.up',
                fontWeight: 600,
                mb: 0.5,
              }}
            >
              {item.okLabel}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.65 }}
            >
              {item.okCaption}
            </Typography>
          </Paper>

          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderColor: 'surface.border',
              bgcolor: 'surface.subtle',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                color: 'market.down',
                fontWeight: 600,
                mb: 0.5,
              }}
            >
              {item.badLabel}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.65 }}
            >
              {item.badCaption}
            </Typography>
          </Paper>
        </Stack>
      </Box>
    </Paper>
  )
}

function MisreadsSection({
  misreads,
}: {
  misreads: IndicatorsContent['misreads']
}) {
  return (
    <Stack
      id={misreads.id}
      component="section"
      sx={{
        gap: 2,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack sx={{ gap: 0.75 }}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
          {misreads.title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {misreads.intro}
        </Typography>
      </Stack>
      <Stack sx={{ gap: 2 }}>
        {misreads.items.map((item) => (
          <MisreadCard key={item.id} item={item} />
        ))}
      </Stack>
    </Stack>
  )
}

/**
 * Reference board for common technical indicators: classified by role, each
 * with principle, formula, parameters, usage, and a schematic diagram. Copy
 * lives in `i18n/indicators` so it stays out of the main message bundle.
 */
function TechnicalIndicatorsView({ content }: { content: IndicatorsContent }) {
  const zh = useLocale() === 'zh'
  const entries = useMemo(
    () => [
      { id: content.path.id, label: content.path.label },
      { id: content.overview.id, label: content.overview.label },
      ...content.categories.flatMap((c) => [
        { id: c.id, label: c.label },
        ...c.indicators.map((i) => ({ id: i.id, label: i.name, nested: true })),
      ]),
      { id: content.compare.id, label: content.compare.label },
      { id: content.divergence.id, label: content.divergence.label },
      { id: content.misreads.id, label: content.misreads.label },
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

      <PathLinks ids={content.markets} />
      <GuideLinks
        links={[
          ['/discipline#sizer', zh ? '仓位计算器' : 'Position sizer'],
          ['/theories#case', zh ? '突破案例' : 'Breakout study'],
        ]}
      />
      <PathSection path={content.path} />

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

      {content.categories.map((category) => (
        <Stack key={category.id} sx={{ gap: 3 }}>
          <Divider />
          <CategorySection
            category={category}
            fields={content.fields}
            labelJoin={content.labelJoin}
          />
        </Stack>
      ))}

      <Divider />
      <CompareSection compare={content.compare} />

      <Divider />
      <DivergenceSection
        divergence={content.divergence}
        labelJoin={content.labelJoin}
      />

      <Divider />
      <MisreadsSection misreads={content.misreads} />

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

export default function TechnicalIndicators() {
  const content = useIndicatorsContent()
  if (!content) return null
  return <TechnicalIndicatorsView content={content} />
}
