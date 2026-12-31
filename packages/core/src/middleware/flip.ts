import type {Placement} from '@floating-ui/utils';
import {
  evaluate,
  getAlignment,
  getAlignmentSides,
  getExpandedPlacements,
  getOppositeAxisPlacements,
  getOppositePlacement,
  getSide,
  getSideAxis,
} from '@floating-ui/utils';

import type {DetectOverflowOptions} from '../detectOverflow';
import type {Derivable, Middleware} from '../types';

export interface FlipOptions extends DetectOverflowOptions {
  /**
   * The axis that runs along the side of the floating element. Determines
   * whether overflow along this axis is checked to perform a flip.
   * @default true
   */
  mainAxis?: boolean | undefined;
  /**
   * The axis that runs along the alignment of the floating element. Determines
   * whether overflow along this axis is checked to perform a flip.
   * - `true`: Whether to check cross axis overflow for both side and alignment flipping.
   * - `false`: Whether to disable all cross axis overflow checking.
   * - `'alignment'`: Whether to check cross axis overflow for alignment flipping only.
   * @default true
   */
  crossAxis?: boolean | 'alignment' | undefined;
  /**
   * Placements to try sequentially if the preferred `placement` does not fit.
   * @default [oppositePlacement] (computed)
   */
  fallbackPlacements?: Array<Placement> | undefined;
  /**
   * What strategy to use when no placements fit.
   * @default 'bestFit'
   */
  fallbackStrategy?: 'bestFit' | 'initialPlacement' | undefined;
  /**
   * Whether to allow fallback to the perpendicular axis of the preferred
   * placement, and if so, which side direction along the axis to prefer.
   * @default 'none' (disallow fallback)
   */
  fallbackAxisSideDirection?: 'none' | 'start' | 'end' | undefined;
  /**
   * Whether to flip to placements with the opposite alignment if they fit
   * better.
   * @default true
   */
  flipAlignment?: boolean | undefined;
}

/**
 * Optimizes the visibility of the floating element by flipping the `placement`
 * in order to keep it in view when the preferred placement(s) will overflow the
 * clipping boundary. Alternative to `autoPlacement`.
 * @see https://floating-ui.com/docs/flip
 */
export const flip = (
  options: FlipOptions | Derivable<FlipOptions> = {},
): Middleware => ({
  name: 'flip',
  options,
  async fn(state) {
    const {
      placement,
      middlewareData,
      rects,
      initialPlacement,
      platform,
      elements,
    } = state;

    const {
      mainAxis: checkMainAxis = true,
      crossAxis: checkCrossAxis = true,
      fallbackPlacements: specifiedFallbackPlacements,
      fallbackStrategy = 'bestFit',
      fallbackAxisSideDirection = 'none',
      flipAlignment = true,
      ...detectOverflowOptions
    } = evaluate(options, state);

    // If a reset by the arrow was caused due to an alignment offset being
    // added, we should skip any logic now since `flip()` has already done its
    // work.
    // https://github.com/floating-ui/floating-ui/issues/2549#issuecomment-1719601643
    if (middlewareData.arrow?.alignmentOffset) {
      return {};
    }

    // Copied before awaiting: overlapping calls can reuse the same array.
    const fallbackPlacements = specifiedFallbackPlacements && [
      ...specifiedFallbackPlacements,
    ];
    const initialSideAxis = getSideAxis(initialPlacement);
    const hasFallbackAxisSideDirection = fallbackAxisSideDirection !== 'none';
    const rtl = await platform.isRTL?.(elements.floating);
    const overflow = await platform.detectOverflow(
      state,
      detectOverflowOptions,
    );

    const overflows = [
      ...(checkMainAxis ? [getSide(placement)] : []),
      ...(checkCrossAxis ? getAlignmentSides(placement, rects, rtl) : []),
      // Scaled layouts add floating-point noise to elements that fit exactly.
    ].map((side) => (Math.abs(overflow[side]) < 1e-4 ? 0 : overflow[side]));

    // One or more sides is overflowing.
    if (!overflows.every((overflow) => overflow <= 0)) {
      const overflowsData = [
        ...(middlewareData.flip?.overflows || []),
        {placement, overflows},
      ];
      const placements = [
        initialPlacement,
        ...(fallbackPlacements || [
          ...(flipAlignment && getAlignment(initialPlacement)
            ? getExpandedPlacements(initialPlacement)
            : [getOppositePlacement(initialPlacement)]),
          ...(hasFallbackAxisSideDirection
            ? getOppositeAxisPlacements(
                initialPlacement,
                flipAlignment,
                fallbackAxisSideDirection,
                rtl,
              )
            : []),
        ]),
      ];
      const nextIndex = (middlewareData.flip?.index || 0) + 1;
      const nextPlacement = placements[nextIndex];

      if (
        nextPlacement &&
        (checkCrossAxis !== 'alignment' ||
          getSideAxis(nextPlacement) === initialSideAxis ||
          // We leave the current main axis only if every placement on that axis
          // overflows the main axis.
          overflowsData.every(
            (d) =>
              getSideAxis(d.placement) !== initialSideAxis ||
              d.overflows[0] > 0,
          ))
      ) {
        // Try next placement and re-run the lifecycle.
        return {
          data: {
            index: nextIndex,
            overflows: overflowsData,
          },
          reset: {
            placement: nextPlacement,
          },
        };
      }

      // First, find the candidates that fit on the mainAxis side of overflow,
      // then find the placement that fits the best on the main crossAxis side.
      let resetPlacement = overflowsData
        .filter((d) => d.overflows[0] <= 0)
        .sort((a, b) => a.overflows[1] - b.overflows[1])[0]?.placement;

      // Otherwise fallback.
      if (!resetPlacement) {
        if (fallbackStrategy === 'bestFit') {
          const getTotalOverflow = (d: (typeof overflowsData)[number]) =>
            d.overflows.reduce(
              (acc, overflow) => acc + (overflow > 0 ? overflow : 0),
              0,
            );

          resetPlacement = overflowsData
            .filter((d) => {
              const currentSideAxis = getSideAxis(d.placement);
              return (
                !hasFallbackAxisSideDirection ||
                currentSideAxis === initialSideAxis ||
                // Create a bias to the `y` side axis due to horizontal
                // reading directions favoring greater width.
                currentSideAxis === 'y'
              );
            })
            .sort((a, b) => getTotalOverflow(a) - getTotalOverflow(b))[0]
            ?.placement;
        } else if (fallbackStrategy === 'initialPlacement') {
          resetPlacement = initialPlacement;
        }
      }

      if (placement !== resetPlacement) {
        return {
          reset: {
            placement: resetPlacement,
          },
        };
      }
    }

    return {};
  },
});
