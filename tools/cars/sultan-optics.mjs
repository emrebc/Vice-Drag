// Half of each lens, in millimetres in the finished sedan's XY projection.
// A kinked lower rail and an ascending return flank a separate row of stop LEDs.
export const sultanOptics = {
  signature: {
    bulbs: [
      [486, 611, 34, 0.62],
      [594, 622, 48, 1],
      [717, 632, 35, 0.35],
    ],
    drl: [
      [9, 'M433 586L477 571H756Q802 571 830 618'],
      [6, 'M470 663L763 679'],
    ],
    amber: [[10, 'M787 673L828 659L849 617', '3 5']],
    run: [
      [12, 'M476 726L708 726Q783 726 803 754L803 788'],
      [10, 'M531 801L603 852L707 847Q773 839 799 817'],
    ],
    stop: [
      [12, 'M529 762H764'],
      [10, 'M586 793H756'],
    ],
  },
  pitch: [18, 15],
  lens: [0.86, 1.14, 0.94],
}
