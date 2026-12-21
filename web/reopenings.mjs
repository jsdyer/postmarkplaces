// Compare fixed-width ISO calendar dates without parsing them through a time zone.
export function readMark(mark, [opened, closed, reopened, ended]) {
  if (!/^\d{4}-\d\d-\d\d$/.test(mark)) return 'Enter a date or compare the two examples.';
  if (mark === opened) return 'This is the first opening date on the card.';
  if (mark === reopened) return 'This is the recorded reopening date.';
  if (mark === closed || mark === ended) return 'This is a recorded closing date. The card gives no time of day.';
  if (mark < opened || mark > ended) return 'This date falls outside both periods. Check the office name and the year.';
  if (mark < closed) return 'This date falls in the first period, before the office closed.';
  if (mark < reopened) return 'This date falls in the gap. Check the year and look for another mark on the envelope.';
  return 'This date falls in the second period, after the office reopened.';
}

if (typeof document !== 'undefined') {
  const dates = Array.from(document.querySelectorAll('.reopening time'), time => time.dateTime);
  const input = document.querySelector('#mark-date');
  const result = document.querySelector('#mark-result');
  function update() {
    result.textContent = readMark(input.validity.valid ? input.value : '', dates);
  }
  for (const button of document.querySelectorAll('.sample-marks button')) {
    button.addEventListener('click', () => {
      input.value = button.dataset.day;
      update();
    });
  }
  input.addEventListener('input', update);
  update();
  document.querySelector('.date-desk').hidden = false;
}
