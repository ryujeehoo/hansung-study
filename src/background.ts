// 툴바 아이콘을 누르면 LMS를 연다 (대시보드는 LMS 페이지 안에 주입된다)
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'https://learn.hansung.ac.kr/' });
});
