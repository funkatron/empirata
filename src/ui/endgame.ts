/** Native dialog supplies focus containment and Escape handling. Dismissal
 * persists through inspection refreshes until another game is loaded. */
export function endgameModal(dialog:HTMLDialogElement,title:HTMLElement,detail:HTMLElement,inspect:HTMLButtonElement,map:HTMLElement){
  let announced=false;
  dialog.addEventListener('close',()=>{if(!dialog.open)map.focus({preventScroll:true});});
  inspect.addEventListener('click',()=>dialog.close());
  return {
    reset(){announced=false;if(dialog.open)dialog.close();},
    show(){
      if(dialog.open)return;
      dialog.showModal();
      // Opening focuses the first action, at the end of a dialog that the statistics can make taller than the
      // screen; the browser then scrolls the result out of view. Start at the top: the actions stay in view (CSS).
      inspect.focus({preventScroll:true});
      dialog.scrollTop=0;
    },
    update(finished:boolean,heading:string,description:string){
      title.textContent=heading;detail.textContent=description;
      if(!finished){announced=false;if(dialog.open)dialog.close();return;}
      if(!announced){announced=true;this.show();}
    }
  };
}
