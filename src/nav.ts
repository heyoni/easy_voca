// 브라우저 방문 기록에 앱 화면을 남겨서 뒤로가기가 앱 안에서 동작하게 함
export type Tab = 'today' | 'sheets' | 'quiz' | 'settings';

export interface NavState {
  tab: Tab;
  view?: 'cards' | 'run'; // cards: 카드 넘기는 중, run: 퀴즈 푸는 중
}

export function pushNav(nav: NavState) {
  history.pushState(nav, '', `#${nav.tab}${nav.view ? '/' + nav.view : ''}`);
}

export function currentView(): NavState['view'] {
  return (history.state as NavState | null)?.view;
}
