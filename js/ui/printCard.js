export function printCard() {
  const printContents = document.getElementById("app").innerHTML;
  const originalContents = document.body.innerHTML;

  document.body.innerHTML = printContents;
  window.print(); // باز کردن دیالوگ چاپ
  document.body.innerHTML = originalContents;
}
