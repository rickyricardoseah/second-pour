import camera from "lucide-static/icons/camera.svg?raw";
import upload from "lucide-static/icons/image-plus.svg?raw";
import book from "lucide-static/icons/book-open.svg?raw";
import journal from "lucide-static/icons/notebook.svg?raw";
import pen from "lucide-static/icons/pen-line.svg?raw";
import clock from "lucide-static/icons/clock-3.svg?raw";
import sake from "lucide-static/icons/milk.svg?raw";
import wine from "lucide-static/icons/wine.svg?raw";
import check from "lucide-static/icons/check.svg?raw";
import plus from "lucide-static/icons/plus.svg?raw";
import bottle from "lucide-static/icons/bottle-wine.svg?raw";
import lock from "lucide-static/icons/lock-keyhole.svg?raw";
import star from "lucide-static/icons/star.svg?raw";
import leaf from "lucide-static/icons/leaf.svg?raw";
import back from "lucide-static/icons/chevron-left.svg?raw";
import eye from "lucide-static/icons/eye.svg?raw";
import temp from "lucide-static/icons/thermometer.svg?raw";
import flower from "lucide-static/icons/flower-2.svg?raw";
import wheat from "lucide-static/icons/wheat.svg?raw";
import drop from "lucide-static/icons/droplet.svg?raw";
import rich from "lucide-static/icons/waves.svg?raw";
import flame from "lucide-static/icons/flame.svg?raw";
import cold from "lucide-static/icons/snowflake.svg?raw";
import sun from "lucide-static/icons/sun.svg?raw";
import next from "lucide-static/icons/chevron-right.svg?raw";
import edit from "lucide-static/icons/notebook-pen.svg?raw";
import grape from "lucide-static/icons/grape.svg?raw";
import stamp from "lucide-static/icons/bookmark.svg?raw";
import search from "lucide-static/icons/search.svg?raw";
const icons = {
  camera,
  upload,
  book,
  journal,
  pen,
  clock,
  sake,
  wine,
  check,
  plus,
  bottle,
  lock,
  star,
  leaf,
  back,
  eye,
  temp,
  flower,
  wheat,
  drop,
  rich,
  flame,
  cold,
  sun,
  next,
  edit,
  grape,
  stamp,
  search,
};
export const icon = (name: keyof typeof icons) =>
  `<span class="ico" aria-hidden="true">${icons[name]}</span>`;
