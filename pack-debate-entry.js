/* Return from the club sign-in link only after Pack starts an authenticated workspace. */
window.packOpenDebateAfterLogin=function(){
 const next=new URL(location.href);
 if(next.searchParams.get('open-debate')!=='1')return false;
 window.location.replace(new URL('debate.html',location.href));
 return true;
};
