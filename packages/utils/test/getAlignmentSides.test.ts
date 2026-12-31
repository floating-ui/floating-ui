import {getAlignmentSides, type Placement} from '../src';

const small = {x: 0, y: 0, width: 40, height: 20};
const large = {x: 0, y: 0, width: 80, height: 60};

// The first side is the one the larger element extends past.
test.each([
  {placement: 'bottom-start', rtl: false, first: 'right', second: 'left'},
  {placement: 'bottom-start', rtl: true, first: 'left', second: 'right'},
  {placement: 'top-end', rtl: false, first: 'left', second: 'right'},
  {placement: 'top-end', rtl: true, first: 'right', second: 'left'},
  {placement: 'right-start', rtl: false, first: 'bottom', second: 'top'},
  {placement: 'left-end', rtl: true, first: 'top', second: 'bottom'},
] as const)('$placement (rtl: $rtl)', ({placement, rtl, first, second}) => {
  const sides = (reference: typeof small, floating: typeof small) =>
    getAlignmentSides(placement as Placement, {reference, floating}, rtl);
  expect(sides(small, large)).toEqual([first, second]);
  expect(sides(large, small)).toEqual([second, first]);
});
