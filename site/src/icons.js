import {
  IconArrowDownToLine, IconBed, IconCandy, IconComb, IconCursorClick, IconHandPointLeft, IconHandPointRight, IconHeart, IconMegaphone, IconMoodSad,
  IconMouse, IconMusic, IconPlay, IconArrowsLeftRight, IconSparkle, IconTornado, IconWaves,
} from '@jannchie/icons/static'

const MOVES = {
  left: IconHandPointLeft, middle: IconCursorClick, right: IconHandPointRight, roll: IconMouse, dizzy: IconTornado, sleep: IconBed, purr: IconHeart, fall: IconArrowDownToLine,
  groom: IconComb, stretch: IconArrowsLeftRight, meow: IconMegaphone, dance: IconMusic, flap: IconWaves, sad: IconMoodSad, crave: IconCandy, showOff: IconSparkle,
}
/** The picture of a move; one that a model brings along has none of its own. */
export const iconOfMove = (m) => MOVES[m] ?? IconPlay
